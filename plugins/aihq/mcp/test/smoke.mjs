// Spawns the built server over stdio, does a real MCP handshake, lists
// tools, and calls hq_status + hq_bootstrap_probe. Exits non-zero on any
// failure so CI can gate on it.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.join(here, "..", "dist", "aihq-kb.mjs");
const projectDir = path.join(here, "fixtures", "empty-project");

const child = spawn("node", [serverPath], {
  env: { ...process.env, AIHQ_PROJECT_DIR: projectDir },
  stdio: ["pipe", "pipe", "pipe"],
});

let buffer = "";
const pending = new Map();
let nextId = 1;

child.stdout.on("data", (chunk) => {
  buffer += chunk.toString("utf8");
  let idx;
  while ((idx = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, idx);
    buffer = buffer.slice(idx + 1);
    if (!line.trim()) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    if (msg.id !== undefined && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  }
});

let stderr = "";
child.stderr.on("data", (c) => (stderr += c.toString()));

function send(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 8000);
    pending.set(id, (msg) => {
      clearTimeout(timeout);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}

let exitCode = 0;
try {
  const init = await send("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "aihq-smoke-test", version: "0.0.0" },
  });
  if (!init?.serverInfo?.name) throw new Error("no serverInfo in initialize response");
  notify("notifications/initialized", {});

  const list = await send("tools/list", {});
  const names = list.tools.map((t) => t.name);
  console.log(`tools/list: ${names.length} tools`);
  for (const must of ["hq_status", "hq_bootstrap_probe", "hq_reload"]) {
    if (!names.includes(must)) throw new Error(`missing core tool: ${must}`);
  }
  // Gated namespaces should be entirely absent for a non-adopted project.
  if (names.some((n) => n.startsWith("index_") || n.startsWith("board_"))) {
    throw new Error("gated tools visible for a project without .aihq/ — namespace gating is broken");
  }

  const status = await send("tools/call", { name: "hq_status", arguments: {} });
  const statusPayload = JSON.parse(status.content[0].text);
  if (statusPayload.data.adopted !== false) throw new Error("hq_status reported adopted:true for a fresh dir");

  const probe = await send("tools/call", { name: "hq_bootstrap_probe", arguments: {} });
  const probePayload = JSON.parse(probe.content[0].text);
  if (typeof probePayload.data.isEmpty !== "boolean") throw new Error("hq_bootstrap_probe malformed response");

  console.log("SMOKE TEST PASSED");
} catch (err) {
  console.error("SMOKE TEST FAILED:", err.message);
  console.error("stderr:", stderr);
  exitCode = 1;
} finally {
  child.kill();
  process.exit(exitCode);
}
