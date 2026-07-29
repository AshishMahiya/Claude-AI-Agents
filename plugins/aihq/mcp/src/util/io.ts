import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, appendFileSync } from "node:fs";
import path from "node:path";

export function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
}

export function readJson<T>(file: string, fallback: T): T {
  if (!existsSync(file)) return fallback;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

// Write via a temp file + rename so a crash mid-write never leaves a
// truncated/corrupt file behind — this is shared JSON that hooks also read.
export function writeJsonAtomic(file: string, data: unknown): void {
  ensureDir(path.dirname(file));
  const tmp = file + ".tmp-" + process.pid + "-" + Date.now();
  writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  renameSync(tmp, file);
}

export function readJsonl<T>(file: string): T[] {
  if (!existsSync(file)) return [];
  const raw = readFileSync(file, "utf8");
  const out: T[] = [];
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    try {
      out.push(JSON.parse(t) as T);
    } catch {
      // skip a corrupt line rather than fail the whole read
    }
  }
  return out;
}

export function appendJsonl(file: string, record: unknown): void {
  ensureDir(path.dirname(file));
  appendFileSync(file, JSON.stringify(record) + "\n", "utf8");
}

export function writeJsonlAtomic(file: string, records: unknown[]): void {
  ensureDir(path.dirname(file));
  const tmp = file + ".tmp-" + process.pid + "-" + Date.now();
  writeFileSync(tmp, records.map((r) => JSON.stringify(r)).join("\n") + (records.length ? "\n" : ""), "utf8");
  renameSync(tmp, file);
}
