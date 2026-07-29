// Exercises the adopted-project path: namespace gating opens up, index
// refresh actually indexes files and builds modules, and the board contract
// (create -> claim -> submit -> validate -> close) round-trips end to end.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rmSync, existsSync } from "node:fs";

const here = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.join(here, "..", "dist", "aihq-kb.mjs");
const projectDir = path.join(here, "fixtures", "adopted-project");
const cacheDir = path.join(projectDir, ".aihq", "cache");
const boardDir = path.join(projectDir, ".aihq", "board");
if (existsSync(cacheDir)) rmSync(cacheDir, { recursive: true, force: true });
if (existsSync(boardDir)) rmSync(boardDir, { recursive: true, force: true });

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
async function call(name, args = {}) {
  const res = await send("tools/call", { name, arguments: args });
  if (res.isError) {
    // Zod rejected the call at the protocol boundary before reaching our
    // handler (e.g. summary:"" against z.string().min(1)) — still a
    // legitimate "malformed input rejected" outcome, just from a layer
    // above our own board.ts schema validation.
    return { ok: false, protocolError: true, error: res.content?.[0]?.text ?? "unknown MCP error" };
  }
  try {
    return JSON.parse(res.content[0].text);
  } catch {
    throw new Error(`tool ${name} returned non-JSON: ${JSON.stringify(res)}`);
  }
}

let exitCode = 0;
try {
  await send("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "aihq-smoke-adopted", version: "0.0.0" } });
  notify("notifications/initialized", {});

  const list = await send("tools/list", {});
  const names = list.tools.map((t) => t.name);
  for (const must of ["index_get_file", "board_create_task", "cache_put_summary", "search_text"]) {
    if (!names.includes(must)) throw new Error(`namespace gating broken: missing ${must} for adopted project (have ${names.length} tools)`);
  }
  console.log(`adopted project exposes ${names.length} tools`);

  const refresh = await call("index_refresh", {});
  if (!refresh.data || refresh.data.scanned < 2) throw new Error(`expected >=2 files scanned, got ${JSON.stringify(refresh)}`);
  console.log("index_refresh:", refresh.data);

  const mod = await call("index_get_module", { moduleId: "api" });
  if (mod.data?.error) throw new Error(`index_get_module failed: ${JSON.stringify(mod.data)}`);
  console.log("module 'api':", mod.data.publicApis);
  if (!mod.data.publicApis.includes("login")) throw new Error("expected symbol 'login' in module public APIs");

  const outline = await call("index_get_file", { path: "src/api/auth.ts", mode: "outline" });
  if (!outline.data.symbols.some((s) => s.name === "AuthService")) throw new Error("outline missing AuthService symbol");

  const search = await call("search_find_relevant_code", { intent: "authentication login" });
  console.log("search results:", search.data.results.map((r) => r.path));

  const created = await call("board_create_task", {
    goal: "Add refresh-token rotation",
    ownerAgent: "backend",
    acceptanceCriteria: ["Old token rejected after use"],
    locks: ["src/api/**"],
  });
  console.log("board_create_task raw:", JSON.stringify(created));
  if (!created.data?.ok) throw new Error(`board_create_task failed: ${JSON.stringify(created)}`);
  const taskId = created.data.taskId;
  console.log("created task", taskId);

  const claimed = await call("board_claim", { taskId, agent: "backend" });
  if (!claimed.data?.ok) throw new Error(`board_claim failed: ${JSON.stringify(claimed)}`);
  console.log("claimed task", taskId);

  const submitted = await call("board_submit_result", {
    taskId,
    agent: "backend",
    status: "completed",
    filesChanged: ["src/api/auth.ts"],
    summary: "Implemented rotation with reuse detection.",
  });
  if (!submitted.data.ok) throw new Error(`board_submit_result failed: ${JSON.stringify(submitted.data)}`);

  // malformed submission must be rejected, not silently accepted — whether
  // by the SDK's zod layer or by board.ts's own schema validator.
  const badSubmit = await call("board_submit_result", { taskId, agent: "backend", status: "completed", filesChanged: [], summary: "", contractVersion: "1.0" });
  const rejected = badSubmit.ok === false || badSubmit.data?.ok === false;
  if (!rejected) throw new Error(`schema validation did not reject empty summary: ${JSON.stringify(badSubmit)}`);
  console.log("schema validation correctly rejected malformed result (protocolError:", !!badSubmit.protocolError, ")");

  const validated = await call("board_validate", { taskId });
  if (!validated.data.result) throw new Error("board_validate missing result");

  const closed = await call("board_close", { taskId, verdict: "accepted" });
  if (!closed.data.ok) throw new Error(`board_close failed: ${JSON.stringify(closed.data)}`);

  console.log("SMOKE TEST (adopted) PASSED");
} catch (err) {
  console.error("SMOKE TEST (adopted) FAILED:", err.message);
  console.error("stderr:", stderr);
  exitCode = 1;
} finally {
  child.kill();
  process.exit(exitCode);
}
