#!/usr/bin/env node
// SubagentStop hook, matched to AIHQ specialist agent types. Blocks a
// specialist from finishing silently: if it claimed a task and never
// called board_submit_result / board_submit_error, it gets sent back.
import path from "node:path";
import { readStdinJson, allow, block } from "./lib/io.mjs";
import { projectDirFrom, loadConfig, readJsonSafe, roleFromAgentType } from "./lib/ctx.mjs";

const SPECIALIST_ROLES = ["frontend", "backend", "database", "qa", "docs", "security"];

const input = await readStdinJson();
const role = roleFromAgentType(input.agent_type);
if (!role || !SPECIALIST_ROLES.includes(role)) allow();

const projectDir = projectDirFrom(input);
if (!loadConfig(projectDir)) allow();

const boardDir = path.join(projectDir, ".aihq", "board");
const idx = readJsonSafe(path.join(boardDir, "index.json"), null);
if (!idx) allow(); // no board yet — nothing to enforce

const inProgressForRole = idx.inProgress
  .map((id) => ({ id, task: readJsonSafe(path.join(boardDir, "tasks", `${id}.json`), null) }))
  .filter(({ task }) => task && task.ownerAgent === role);

for (const { id } of inProgressForRole) {
  const hasResult = readJsonSafe(path.join(boardDir, "results", `${id}.${role}.json`), null);
  const hasError = readJsonSafe(path.join(boardDir, "errors", `${id}.${role}.json`), null);
  if (!hasResult && !hasError) {
    block(
      `AIHQ: task ${id} is claimed by "${role}" but has no board_submit_result or board_submit_error. ` +
        `Submit one of those before finishing — see skill "agent-protocol".`
    );
  }
}

allow();
