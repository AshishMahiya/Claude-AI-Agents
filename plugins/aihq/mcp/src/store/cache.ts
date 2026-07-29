import path from "node:path";
import { existsSync, rmSync } from "node:fs";
import { readJson, writeJsonAtomic, ensureDir } from "../util/io.js";
import type { CachedSummary } from "../types.js";
import type { Context } from "../context.js";

// SHA256-keyed, content-addressed summary cache. Callers compute the key
// (file hash, or a cascade hash over member hashes for modules/architecture)
// so a rename or revert is an instant hit and one changed file in a module
// never invalidates its siblings.
export class SummaryCache {
  private ctx: Context;
  private hits = 0;
  private misses = 0;

  constructor(ctx: Context) {
    this.ctx = ctx;
  }

  private fileFor(key: string): string {
    const dir = path.join(this.ctx.cacheDir, "summaries", key.slice(0, 2));
    return path.join(dir, key + ".json");
  }

  get(key: string): CachedSummary | undefined {
    const file = this.fileFor(key);
    if (!existsSync(file)) {
      this.misses++;
      return undefined;
    }
    this.hits++;
    return readJson<CachedSummary | undefined>(file, undefined);
  }

  put(summary: CachedSummary): void {
    const file = this.fileFor(summary.key);
    ensureDir(path.dirname(file));
    writeJsonAtomic(file, summary);
  }

  invalidate(key: string): void {
    const file = this.fileFor(key);
    if (existsSync(file)) rmSync(file);
  }

  invalidateAll(): void {
    const dir = path.join(this.ctx.cacheDir, "summaries");
    if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  }

  stats(): { hits: number; misses: number; hitRatio: number } {
    const total = this.hits + this.misses;
    return { hits: this.hits, misses: this.misses, hitRatio: total ? this.hits / total : 0 };
  }
}
