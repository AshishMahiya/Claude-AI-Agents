#!/usr/bin/env node
// SessionStart hook. Cheap, silent when there's nothing to say: if the
// project hasn't adopted AIHQ, says nothing (main thread stays quiet).
// If it has, gives a one-line status and flags a stale index or a plugin
// version ahead of the project's recorded frameworkVersion (→ suggest sync).
import path from "node:path";
import { existsSync, statSync } from "node:fs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readStdinJson, additionalContext, allow } from "./lib/io.mjs";
import { projectDirFrom, loadConfig } from "./lib/ctx.mjs";

const input = await readStdinJson();
const projectDir = projectDirFrom(input);
const cfg = loadConfig(projectDir);
if (!cfg) allow();

const here = path.dirname(fileURLToPath(import.meta.url));
let pluginVersion = cfg.frameworkVersion;
try {
  const pluginJson = JSON.parse(readFileSync(path.join(here, "..", ".claude-plugin", "plugin.json"), "utf8"));
  pluginVersion = pluginJson.version;
} catch {
  /* fall back to the config's own recorded version */
}

const notes = [`AIHQ is active on this project (namespaces: ${(cfg.namespaces ?? []).join(", ")}).`];

const filesJsonl = path.join(projectDir, ".aihq", "cache", "files.jsonl");
if (existsSync(filesJsonl)) {
  const ageMs = Date.now() - statSync(filesJsonl).mtimeMs;
  if (ageMs > 1000 * 60 * 60) {
    notes.push(`Index is ${Math.round(ageMs / 60000)} min old — call index_refresh if files changed outside this session.`);
  }
} else {
  notes.push(`No index yet — run index_refresh before relying on KB search/outline tools.`);
}

if (pluginVersion && cfg.frameworkVersion && pluginVersion !== cfg.frameworkVersion) {
  notes.push(`Plugin is v${pluginVersion}, project was generated at v${cfg.frameworkVersion} — run /aihq:sync.`);
}

additionalContext(notes.join(" "), "SessionStart");
