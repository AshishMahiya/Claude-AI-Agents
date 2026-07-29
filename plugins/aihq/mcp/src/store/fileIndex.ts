import path from "node:path";
import { readFileSync, existsSync, statSync } from "node:fs";
import { walk } from "./walker.js";
import { sha256File, sha256Str } from "./hash.js";
import { extractSymbols } from "../lang/symbols.js";
import { extractImports, resolveImport } from "../lang/imports.js";
import { readJsonl, writeJsonlAtomic, readJson, writeJsonAtomic } from "../util/io.js";
import type { FileRecord, SymbolRecord, ImportRecord, AihqConfig } from "../types.js";
import type { Context } from "../context.js";

interface ModuleRule {
  pattern: string;
  moduleFromSegment: number;
}

function inferModule(relPath: string, rules: ModuleRule[]): string {
  const segs = relPath.split("/");
  for (const rule of rules) {
    const re = new RegExp(rule.pattern);
    if (re.test(relPath)) {
      const seg = segs[rule.moduleFromSegment];
      if (seg) return seg;
    }
  }
  // Default: second path segment (first is usually src/, app/, etc.), else first.
  return segs.length > 1 ? segs[0]! + "/" + segs[1]! : segs[0] ?? "root";
}

export class FileIndex {
  private ctx: Context;
  private files = new Map<string, FileRecord>();
  private symbols = new Map<string, SymbolRecord[]>();
  private imports = new Map<string, ImportRecord[]>();
  private rev = 0;
  private filesJsonl: string;
  private revFile: string;

  constructor(ctx: Context) {
    this.ctx = ctx;
    this.filesJsonl = path.join(ctx.cacheDir, "files.jsonl");
    this.revFile = path.join(ctx.cacheDir, "rev");
  }

  get indexRev(): number {
    return this.rev;
  }

  loadFromDisk(): void {
    const records = readJsonl<FileRecord>(this.filesJsonl);
    for (const r of records) this.files.set(r.path, r);
    this.rev = readJson<{ rev: number }>(this.revFile, { rev: 0 }).rev ?? 0;
  }

  private persist(): void {
    writeJsonlAtomic(this.filesJsonl, [...this.files.values()]);
    writeJsonAtomic(this.revFile, { rev: this.rev });
  }

  size(): number {
    return this.files.size;
  }

  get(relPath: string): FileRecord | undefined {
    return this.files.get(relPath);
  }

  all(): FileRecord[] {
    return [...this.files.values()];
  }

  getSymbols(relPath: string): SymbolRecord[] {
    return this.symbols.get(relPath) ?? [];
  }

  getImports(relPath: string): ImportRecord[] {
    return this.imports.get(relPath) ?? [];
  }

  // Incremental refresh: mtime+size fast path avoids hashing unchanged
  // files; hashing only happens when those differ, symbol/import
  // extraction only when the hash differs. Deletes files that vanished.
  refresh(cfg: AihqConfig, scopePaths?: string[]): { scanned: number; changed: number; durationMs: number } {
    const started = Date.now();
    const entries = walk(this.ctx.projectDir, cfg.ignore ?? []);
    const seen = new Set<string>();
    let changed = 0;
    const moduleRules = cfg.moduleRules ?? [];

    for (const entry of entries) {
      if (scopePaths && scopePaths.length && !scopePaths.some((p) => entry.relPath.startsWith(p))) {
        const existing = this.files.get(entry.relPath);
        if (existing) seen.add(entry.relPath);
        continue;
      }
      seen.add(entry.relPath);
      const existing = this.files.get(entry.relPath);
      if (existing && existing.mtimeMs === entry.mtimeMs && existing.size === entry.size) {
        continue; // fast path: unchanged
      }
      const sha256 = sha256File(entry.absPath);
      if (existing && existing.sha256 === sha256) {
        // touched but content identical (e.g. checkout) — refresh stat, skip re-extraction
        this.files.set(entry.relPath, { ...existing, mtimeMs: entry.mtimeMs, size: entry.size });
        continue;
      }
      changed++;
      const ext = path.extname(entry.relPath);
      let content = "";
      try {
        content = readFileSync(entry.absPath, "utf8");
      } catch {
        content = "";
      }
      const syms = extractSymbols(ext, content);
      const imps = extractImports(ext, content);
      this.symbols.set(entry.relPath, syms);
      this.imports.set(entry.relPath, imps);
      const rec: FileRecord = {
        path: entry.relPath,
        size: entry.size,
        mtimeMs: entry.mtimeMs,
        sha256,
        lang: ext.replace(/^\./, "") || "unknown",
        module: inferModule(entry.relPath, moduleRules),
        symbolsSha: sha256Str(syms.map((s) => s.name + s.kind).join("|")),
        importsSha: sha256Str(imps.map((i) => i.target).join("|")),
        loc: content ? content.split("\n").length : 0,
      };
      this.files.set(entry.relPath, rec);
    }

    // Drop records for files that no longer exist.
    for (const key of [...this.files.keys()]) {
      if (!seen.has(key)) {
        this.files.delete(key);
        this.symbols.delete(key);
        this.imports.delete(key);
        changed++;
      }
    }

    // Resolve import targets to project files now that the full path set is known.
    const allPaths = [...this.files.keys()];
    for (const [rel, imps] of this.imports) {
      for (const imp of imps) {
        if (!imp.resolvedPath) imp.resolvedPath = resolveImport(imp.target, allPaths);
      }
      this.imports.set(rel, imps);
    }

    if (changed > 0) this.rev++;
    this.persist();
    return { scanned: entries.length, changed, durationMs: Date.now() - started };
  }

  staleness(): { stale: boolean; ageMs: number } {
    if (!existsSync(this.filesJsonl)) return { stale: true, ageMs: Infinity };
    const ageMs = Date.now() - statSync(this.filesJsonl).mtimeMs;
    return { stale: ageMs > 1000 * 60 * 30, ageMs }; // 30 min heuristic
  }
}
