import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import ignoreDefaults from "../../../data/ignore-defaults.json" with { type: "json" };

export interface WalkEntry {
  absPath: string;
  relPath: string;
  size: number;
  mtimeMs: number;
}

interface IgnoreDefaults {
  dirs: string[];
  fileGlobs: string[];
  maxFileSizeBytes: number;
}

const defaults = ignoreDefaults as IgnoreDefaults;
const ignoredDirNames = new Set(defaults.dirs);

function globToRegExp(glob: string): RegExp {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`);
}

const fileGlobRegexes = defaults.fileGlobs.map(globToRegExp);

function isIgnoredFile(name: string): boolean {
  return fileGlobRegexes.some((re) => re.test(name));
}

// Simple, dependency-free recursive walk. Fine up to tens of thousands of
// files; if that ever becomes the bottleneck, swap in a worker-based walker
// without changing the FileRecord shape callers depend on.
export function walk(rootDir: string, extraIgnoreGlobs: string[] = []): WalkEntry[] {
  const extraRegexes = extraIgnoreGlobs.map(globToRegExp);
  const out: WalkEntry[] = [];

  function recurse(dir: string): void {
    let entries: import("node:fs").Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (ignoredDirNames.has(entry.name) || entry.name.startsWith(".") && entry.name !== ".") {
          if (entry.name !== "." && entry.name !== "..") {
            if (ignoredDirNames.has(entry.name)) continue;
            // dotdirs other than known project ones (.github, .vscode handled by ignoredDirNames
            // list above where relevant) are skipped by default to avoid indexing tool config noise.
            if (entry.name.startsWith(".") && ![".github"].includes(entry.name)) continue;
          }
        }
        recurse(path.join(dir, entry.name));
        continue;
      }
      if (!entry.isFile()) continue;
      if (isIgnoredFile(entry.name)) continue;
      const absPath = path.join(dir, entry.name);
      const relPath = path.relative(rootDir, absPath).split(path.sep).join("/");
      if (extraRegexes.some((re) => re.test(relPath))) continue;
      let st;
      try {
        st = statSync(absPath);
      } catch {
        continue;
      }
      if (st.size > defaults.maxFileSizeBytes) continue;
      out.push({ absPath, relPath, size: st.size, mtimeMs: st.mtimeMs });
    }
  }

  recurse(rootDir);
  return out;
}
