// Shared stdin/stdout helpers for AIHQ hook scripts. Zero npm dependencies
// on purpose — hooks spawn `node` per matched tool call, so cold-start cost
// is what it is; keeping this file dependency-free keeps that cost minimal.

export async function readStdinJson() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function allow(extra = {}) {
  process.stdout.write(JSON.stringify({ ...extra }));
  process.exit(0);
}

export function deny(reason, hookEventName = "PreToolUse") {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName, permissionDecision: "deny", permissionDecisionReason: reason },
    })
  );
  process.exit(0);
}

export function ask(reason, hookEventName = "PreToolUse") {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName, permissionDecision: "ask", permissionDecisionReason: reason },
    })
  );
  process.exit(0);
}

export function block(reason) {
  process.stdout.write(JSON.stringify({ decision: "block", reason }));
  process.exit(0);
}

export function additionalContext(text, hookEventName = "SubagentStart") {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext: text } }));
  process.exit(0);
}
