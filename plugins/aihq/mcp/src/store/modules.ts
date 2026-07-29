import path from "node:path";
import { readJson, writeJsonAtomic } from "../util/io.js";
import { sha256Str } from "./hash.js";
import type { FileIndex } from "./fileIndex.js";
import type { ModuleRecord } from "../types.js";
import type { Context } from "../context.js";

// Mechanical module records, built purely from the file index (paths +
// import edges). Purpose/owner start empty; the Planner (or a user) fills
// them in during bootstrap without AIHQ ever reading file bodies for it —
// only names are needed for that step.
export function buildModules(ctx: Context, index: FileIndex): ModuleRecord[] {
  const byModule = new Map<string, ModuleRecord>();
  for (const f of index.all()) {
    if (!byModule.has(f.module)) {
      byModule.set(f.module, { id: f.module, purpose: "", owner: "", deps: [], files: [], publicApis: [], tables: [], tests: [], source: "mechanical" });
    }
    const m = byModule.get(f.module)!;
    m.files.push(f.path);
    if (/test|spec|__tests__/i.test(f.path)) m.tests.push(f.path);
    if (f.lang === "sql") {
      for (const sym of index.getSymbols(f.path)) if (sym.kind === "table") m.tables.push(sym.name);
    }
    for (const sym of index.getSymbols(f.path)) {
      if (["function", "class", "interface", "component"].includes(sym.kind) && !sym.name.startsWith("_")) {
        m.publicApis.push(sym.name);
      }
    }
  }

  // Cross-module dependency edges from resolved imports.
  for (const f of index.all()) {
    const srcModule = f.module;
    for (const imp of index.getImports(f.path)) {
      if (!imp.resolvedPath) continue;
      const target = index.get(imp.resolvedPath);
      if (target && target.module !== srcModule) {
        const m = byModule.get(srcModule)!;
        if (!m.deps.includes(target.module)) m.deps.push(target.module);
      }
    }
  }

  for (const m of byModule.values()) {
    m.publicApis = [...new Set(m.publicApis)].slice(0, 40);
    m.tables = [...new Set(m.tables)];
  }

  return [...byModule.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function moduleCascadeKey(index: FileIndex, moduleId: string): string {
  const files = index.all().filter((f) => f.module === moduleId).map((f) => f.sha256).sort();
  return sha256Str(moduleId + "|" + files.join(","));
}

export function architectureCascadeKey(index: FileIndex): string {
  const modules = [...new Set(index.all().map((f) => f.module))].sort();
  const key = modules.map((m) => m + ":" + moduleCascadeKey(index, m)).join(",");
  return sha256Str(key);
}

const MODULES_FILE = "modules.json";

export function loadModulesFile(ctx: Context): { generated: { modules: ModuleRecord[] }; overrides: { modules: Partial<ModuleRecord>[] } } {
  return readJson(path.join(ctx.knowledgeDir, MODULES_FILE), { generated: { modules: [] }, overrides: { modules: [] } });
}

export function saveGeneratedModules(ctx: Context, modules: ModuleRecord[]): void {
  const existing = loadModulesFile(ctx);
  writeJsonAtomic(path.join(ctx.knowledgeDir, MODULES_FILE), { generated: { modules }, overrides: existing.overrides });
}

export function mergedModules(ctx: Context): ModuleRecord[] {
  const { generated, overrides } = loadModulesFile(ctx);
  const overrideById = new Map((overrides.modules ?? []).map((o) => [o.id, o]));
  return generated.modules.map((m) => ({ ...m, ...(overrideById.get(m.id) ?? {}) }));
}
