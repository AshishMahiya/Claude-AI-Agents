#!/usr/bin/env node
// SubagentStart hook, matched to AIHQ specialist agent types. Injects the
// claimed (or oldest open) task, the project-tailored brief, the checklist,
// and the scope rules into the subagent's own context. This is what lets
// agent files stay generic in the plugin — adaptation happens here, per
// spawn, instead of by rewriting agent files per project.
import path from "node:path";
import { readStdinJson, additionalContext, allow } from "./lib/io.mjs";
import { projectDirFrom, loadConfig, readFileIfExists, findOldestOpenTaskForRole, roleFromAgentType } from "./lib/ctx.mjs";

const SPECIALIST_ROLES = ["frontend", "backend", "database", "qa", "docs", "security"];

const input = await readStdinJson();
const role = roleFromAgentType(input.agent_type);

if (!role || !SPECIALIST_ROLES.includes(role)) {
  allow(); // planner, or a non-AIHQ subagent — nothing to inject
}

const projectDir = projectDirFrom(input);
const cfg = loadConfig(projectDir);
if (!cfg) allow(); // project hasn't run /aihq:init yet — nothing to inject

const aihq = path.join(projectDir, ".aihq");
const brief = readFileIfExists(path.join(aihq, "agents", `${role}.md`));
const checklist = readFileIfExists(path.join(aihq, "checklists", `${role}.md`));

let task = null;
const taskIdMatch = /\bT-\d{4}(?:-R\d+)?\b/.exec(input.prompt ?? "");
if (taskIdMatch) {
  const t = readFileIfExists(path.join(aihq, "board", "tasks", `${taskIdMatch[0]}.json`));
  if (t) task = JSON.parse(t);
}
if (!task) task = findOldestOpenTaskForRole(projectDir, role);

const sections = [];
sections.push(
  `You are running as the AIHQ "${role}" specialist. This context was injected automatically — your actual prompt was likely just "execute task ${taskIdMatch?.[0] ?? "..."}", intentionally minimal.`
);
if (task) {
  sections.push(`## Your task\n\n${JSON.stringify(task, null, 2)}`);
} else {
  sections.push(`## Your task\n\nNo open AIHQ task was found for role "${role}". Check with the Planner before doing anything — do not invent work.`);
}
if (brief) sections.push(`## Your brief\n\n${brief}`);
if (checklist) sections.push(`## Your checklist (confirm before board_submit_result)\n\n${checklist}`);
sections.push(
  `## Reminder\n\nOnly JSON summaries leave this run — see skill "agent-protocol". End with exactly one of board_submit_result / board_submit_error.`
);

additionalContext(sections.join("\n\n---\n\n"));
