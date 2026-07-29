# The AIHQ agent protocol

This is the reference version of
[`plugins/aihq/skills/agent-protocol/SKILL.md`](../plugins/aihq/skills/agent-protocol/SKILL.md),
which is what actually gets preloaded into every specialist. Read that file
for the authoritative, agent-facing version; this page is for humans.

## Task

```json
{
  "taskId": "T-0042", "goal": "...", "businessContext": "...",
  "ownerAgent": "backend", "priority": "high",
  "requiredFiles": [], "dependencies": [],
  "acceptanceCriteria": ["..."], "estimatedComplexity": "M",
  "expectedOutput": "...", "validationSteps": ["npm test -- auth"],
  "status": "open", "createdBy": "planner", "createdAt": "...", "locks": ["src/api/auth/**"]
}
```

Created via `board_create_task`, schema-validated on write. Claimed via
`board_claim`, which takes the task's path-glob locks — a conflicting claim
against an already-locked path is rejected, not silently allowed to race.

## Result (success)

```json
{
  "taskId": "T-0042", "agent": "backend", "status": "completed",
  "filesChanged": [], "summary": "...", "publicInterfaces": [],
  "risks": [], "nextSteps": [], "contractVersion": "1.0"
}
```

Submitted via `board_submit_result`, schema-validated — a missing
`summary` or an invalid `status` value is rejected with a field-level
error, not silently accepted as a degenerate result.

## Error report (failure)

```json
{
  "taskId": "T-0042", "agent": "backend", "reason": "...",
  "filesInspected": [], "possibleSolutions": [{ "option": "...", "confidence": 0.8 }],
  "confidence": 0.7, "blockedOn": ["database"]
}
```

Submitted via `board_submit_error`. The Planner reads it through
`board_validate` and chooses: re-scope, split off a dependency task for the
agent named in `blockedOn`, escalate to the user, or accept partial — never
fixes it directly, since the Planner has no `Edit` tool.

## Enforcement of the contract

- `board_submit_result`/`board_submit_error` reject malformed payloads
  server-side — this is what makes "only JSON summaries move between
  agents" a real constraint instead of a prompt-level suggestion.
- A `SubagentStop` hook checks whether the agent's claimed task has a
  result or error record before letting it finish; if neither exists, it's
  sent back rather than allowed to vanish silently.
- Validation and close (`board_validate`, `board_close`) are Planner-only
  in practice (nothing else has a reason to call them) — a `"rework"`
  verdict spawns a follow-up task (`T-0042-R1`) carrying the prior result
  and the failed criteria.

## Metrics

`metrics_record`/`metrics_report`, backed by a `PostToolUse` hook that logs
every tool call. Gives real numbers for files read, tool mix, per-agent
wall clock, and cache hit ratio. Token figures are a `bytesOut/4` proxy,
labeled `approx` — use `/cost` or an OTel export for the real number.
