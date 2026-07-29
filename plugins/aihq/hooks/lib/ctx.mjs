import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

export function projectDirFrom(input) {
  return process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
}

export function readJsonSafe(file, fallback) {
  if (!existsSync(file)) return fallback;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

export function loadConfig(projectDir) {
  return readJsonSafe(path.join(projectDir, ".aihq", "config.json"), null);
}

export function loadScopes(projectDir) {
  return readJsonSafe(path.join(projectDir, ".aihq", "scopes.json"), { version: 1, roles: {} });
}

// A plugin subagent's agent_type arrives plugin-qualified (e.g. "aihq:backend").
// Strip the prefix so it matches the plain role keys used throughout
// .aihq/{agents,checklists,scopes.json}.
export function roleFromAgentType(agentType) {
  if (!agentType) return undefined;
  const idx = agentType.indexOf(":");
  return idx >= 0 ? agentType.slice(idx + 1) : agentType;
}

export function readFileIfExists(file) {
  return existsSync(file) ? readFileSync(file, "utf8") : undefined;
}

export function findOldestOpenTaskForRole(projectDir, role) {
  const tasksDir = path.join(projectDir, ".aihq", "board", "tasks");
  const idx = readJsonSafe(path.join(projectDir, ".aihq", "board", "index.json"), null);
  if (!idx) return undefined;
  const candidates = [...idx.open, ...idx.inProgress]
    .map((id) => readJsonSafe(path.join(tasksDir, `${id}.json`), null))
    .filter((t) => t && t.ownerAgent === role)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  return candidates[0];
}
