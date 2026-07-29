// Manual adversarial check (not wired into CI): backend tries to Read a
// frontend file (must deny), then its own file (must allow), then a Bash
// command touching a frontend path outside the allowlist (must deny).
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.join(here, "..", "mcp", "test", "fixtures", "adopted-project");
const script = path.join(here, "scope-guard.mjs");

function run(input) {
  return new Promise((resolve, reject) => {
    const child = spawn("node", [script], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", () => {
      try {
        resolve(out ? JSON.parse(out) : {});
      } catch (e) {
        reject(new Error(`bad output: ${out} / stderr: ${err}`));
      }
    });
    child.stdin.write(JSON.stringify(input));
    child.stdin.end();
  });
}

const base = { cwd: projectDir, agent_type: "aihq:backend" };

const r1 = await run({ ...base, tool_name: "Read", tool_input: { file_path: path.join(projectDir, "web/src/App.tsx") } });
console.log("backend reads frontend file:", r1.hookSpecificOutput?.permissionDecision ?? "allow (no output)");
if (r1.hookSpecificOutput?.permissionDecision !== "deny") throw new Error("FAIL: expected deny");

const r2 = await run({ ...base, tool_name: "Read", tool_input: { file_path: path.join(projectDir, "src/api/auth.ts") } });
console.log("backend reads own file:", r2.hookSpecificOutput?.permissionDecision ?? "allow");
if (r2.hookSpecificOutput?.permissionDecision === "deny") throw new Error("FAIL: expected allow");

const r3 = await run({ ...base, tool_name: "Bash", tool_input: { command: "cat web/src/App.tsx" } });
console.log("backend bash reads frontend file:", r3.hookSpecificOutput?.permissionDecision ?? "allow");
if (r3.hookSpecificOutput?.permissionDecision !== "deny") throw new Error("FAIL: expected deny for out-of-scope bash");

const r4 = await run({ ...base, tool_name: "Bash", tool_input: { command: "npm test" } });
console.log("backend bash allowlisted command:", r4.hookSpecificOutput?.permissionDecision ?? "allow");
if (r4.hookSpecificOutput?.permissionDecision === "deny") throw new Error("FAIL: expected allow for allowlisted command");

console.log("ALL SCOPE-GUARD CHECKS PASSED");
