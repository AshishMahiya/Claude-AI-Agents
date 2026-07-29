import path from "node:path";
import { existsSync } from "node:fs";
import { readJson, writeJsonAtomic, ensureDir } from "./util/io.js";
import type { AihqConfig } from "./types.js";

export const DEFAULT_CONFIG: AihqConfig = {
  version: 1,
  frameworkVersion: "0.1.0",
  namespaces: ["index", "arch", "search", "cache", "git", "docs", "board", "metrics"],
  database: { enabled: false },
  commands: {},
  layers: {},
  ignore: [],
  moduleRules: [],
  docs: { roots: ["docs"] },
  board: { commit: true },
};

export class Context {
  readonly projectDir: string;
  readonly aihqDir: string;
  readonly configPath: string;
  readonly cacheDir: string;
  readonly boardDir: string;
  readonly knowledgeDir: string;

  constructor(projectDir: string) {
    this.projectDir = projectDir;
    this.aihqDir = path.join(projectDir, ".aihq");
    this.configPath = path.join(this.aihqDir, "config.json");
    this.cacheDir = process.env.AIHQ_CACHE_DIR || path.join(this.aihqDir, "cache");
    this.boardDir = path.join(this.aihqDir, "board");
    this.knowledgeDir = path.join(this.aihqDir, "knowledge");
  }

  get adopted(): boolean {
    return existsSync(this.aihqDir);
  }

  loadConfig(): AihqConfig {
    const generated = readJson<AihqConfig>(this.configPath, DEFAULT_CONFIG);
    return { ...DEFAULT_CONFIG, ...generated };
  }

  saveConfig(cfg: AihqConfig): void {
    ensureDir(this.aihqDir);
    writeJsonAtomic(this.configPath, cfg);
  }

  rel(absPath: string): string {
    return path.relative(this.projectDir, absPath).split(path.sep).join("/");
  }

  abs(relPath: string): string {
    return path.join(this.projectDir, relPath);
  }
}

export function resolveProjectDir(): string {
  return process.env.AIHQ_PROJECT_DIR || process.cwd();
}
