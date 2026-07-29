<!-- AIHQ:BEGIN id=claude-section kind=generated v=1 hash=sha256:{{CONTENT_HASH}} -->
## AIHQ

This project uses the AIHQ multi-agent framework. Prefer `mcp__plugin_aihq_kb__*`
tools over reading files directly — they answer most orientation questions
(file outlines, module ownership, architecture, search) far more cheaply
than opening files. Specialist agents are scoped to `.aihq/scopes.json` and
enforced by a PreToolUse hook; if a tool call is denied, create or find a
task for the owning agent instead of working around the scope. The task
board lives at `.aihq/board/`; see `.aihq/agents/` and `.aihq/checklists/`
for per-agent briefs. Run `/aihq:doctor` if anything here looks stale.
<!-- AIHQ:END id=claude-section -->
