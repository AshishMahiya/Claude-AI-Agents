#!/usr/bin/env node
// PreToolUse hook, matcher "Read|Edit|Write|NotebookEdit|Grep|Glob|Bash|PowerShell".
// Real, harness-level enforcement for file tools; best-effort for Bash — see
// docs/enforcement.md. Keep this file dependency-free and fast: it spawns
// once per matched tool call across every specialist's session.
import path from "node:path";
import { readStdinJson, allow, deny, ask } from "./lib/io.mjs";
import { projectDirFrom, loadScopes, roleFromAgentType } from "./lib/ctx.mjs";
import { matchesAny, extractPathLikeTokens } from "./lib/match.mjs";

const input = await readStdinJson();
const role = roleFromAgentType(input.agent_type);
if (!role) allow(); // main thread / no agent context — unrestricted by design

const projectDir = projectDirFrom(input);
const scopes = loadScopes(projectDir);
const roleScope = scopes.roles?.[role];
if (!roleScope || roleScope.mode === "off") allow();

function toRel(p) {
  if (!p) return undefined;
  const abs = path.isAbsolute(p) ? p : path.join(projectDir, p);
  const rel = path.relative(projectDir, abs).split(path.sep).join("/");
  return rel.startsWith("..") ? undefined : rel; // outside the project tree entirely: not this hook's concern
}

function ownerOf(relPath) {
  for (const [otherRole, s] of Object.entries(scopes.roles ?? {})) {
    if (otherRole !== role && matchesAny(relPath, s.write ?? [])) return otherRole;
  }
  return "another specialist";
}

function checkPaths(relPaths, needsWrite) {
  const bad = relPaths.filter((p) => {
    if (matchesAny(p, roleScope.deny ?? [])) return true;
    const allowedSet = needsWrite ? roleScope.write ?? [] : [...(roleScope.read ?? []), ...(roleScope.write ?? [])];
    return !matchesAny(p, allowedSet);
  });
  return bad;
}

const toolName = input.tool_name;
const toolInput = input.tool_input ?? {};

if (["Read", "Edit", "Write", "NotebookEdit"].includes(toolName)) {
  const rel = toRel(toolInput.file_path ?? toolInput.notebook_path);
  if (!rel) allow();
  const bad = checkPaths([rel], toolName !== "Read");
  if (bad.length) {
    deny(
      `AIHQ scope: "${role}" may not ${toolName === "Read" ? "read" : "edit"} ${bad[0]} (owned by "${ownerOf(bad[0])}"). ` +
        `Use an mcp__plugin_aihq_kb__index_* tool for read-only facts, or ask the Planner to create a task for the owning agent.`
    );
  }
  allow();
}

if (["Grep", "Glob"].includes(toolName)) {
  const rel = toRel(toolInput.path);
  if (!rel) allow(); // no explicit path scope (e.g. searching cwd broadly) — let it through, Read/Edit still gate actual access
  const bad = checkPaths([rel], false);
  if (bad.length) {
    deny(`AIHQ scope: "${role}" may not search under ${bad[0]} (owned by "${ownerOf(bad[0])}"). Use mcp__plugin_aihq_kb__search_* instead.`);
  }
  allow();
}

if (["Bash", "PowerShell"].includes(toolName)) {
  const command = toolInput.command ?? "";
  const policy = roleScope.bashPolicy ?? "open";
  if (policy === "deny") {
    deny(`AIHQ scope: "${role}" has no Bash access. Ask the Planner to route this through the owning specialist.`);
  }
  if (policy === "allowlist") {
    const allowlist = roleScope.bashAllowlist ?? [];
    const matchesAllowlist = allowlist.some((prefix) => command.trim().startsWith(prefix));
    if (matchesAllowlist) allow();
    const tokens = extractPathLikeTokens(command);
    const rels = tokens.map(toRel).filter(Boolean);
    const bad = checkPaths(rels, true);
    if (bad.length) {
      deny(`AIHQ scope: Bash command touches ${bad[0]} (owned by "${ownerOf(bad[0])}") and isn't on the allowlist. Documented limitation: path extraction from shell commands is heuristic — see docs/enforcement.md.`);
    }
    if (rels.length === 0 && tokens.length > 0) {
      // command has path-like tokens we couldn't resolve into the project tree — ambiguous, don't silently allow
      ask(`AIHQ: Bash command isn't on the allowlist and its targets couldn't be verified against "${role}"'s scope. Approve manually if this is expected.`);
    }
  }
  allow();
}

allow();
