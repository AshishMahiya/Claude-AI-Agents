#!/usr/bin/env node
// PostToolUse hook, matcher "*". Appends one line per tool call so
// metrics_report has real filesRead/tool-mix/per-agent numbers instead of
// nothing. Token counts are NOT available here — bytesOut is a proxy only,
// and metrics_report labels it as such. Fails silently and fast: metrics
// must never be able to break a tool call.
import path from "node:path";
import { appendFileSync, mkdirSync } from "node:fs";
import { readStdinJson, allow } from "./lib/io.mjs";
import { projectDirFrom, loadConfig, roleFromAgentType } from "./lib/ctx.mjs";

const input = await readStdinJson();
const projectDir = projectDirFrom(input);
const cfg = loadConfig(projectDir);
if (!cfg) allow(); // not adopted — nothing to record

try {
  const role = roleFromAgentType(input.agent_type);
  const responseText = typeof input.tool_response === "string" ? input.tool_response : JSON.stringify(input.tool_response ?? {});
  const toolInput = input.tool_input ?? {};
  const record = {
    ts: new Date().toISOString(),
    event: "tool_call",
    agentId: input.agent_id,
    agentType: role,
    tool: input.tool_name,
    ok: input.tool_response?.isError !== true,
    bytesOut: Buffer.byteLength(responseText, "utf8"),
    path: toolInput.file_path ?? toolInput.path ?? undefined,
  };
  const metricsDir = path.join(projectDir, ".aihq", "metrics");
  mkdirSync(metricsDir, { recursive: true });
  appendFileSync(path.join(metricsDir, "runs.jsonl"), JSON.stringify(record) + "\n", "utf8");
} catch {
  // metrics are best-effort; never fail the tool call over a logging error
}

allow();
