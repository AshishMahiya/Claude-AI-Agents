---
name: agent-protocol
description: The AIHQ task/result/error JSON contract. Preloaded into every specialist agent via frontmatter `skills:` — read this before your first board_submit_result or board_submit_error call, and whenever unsure what to report.
---

# AIHQ agent protocol

Only JSON summaries move between you and the Planner. Never a transcript,
never terminal output, never a whole file's contents, never a stack trace
dump. If it wouldn't fit comfortably in a few sentences, it belongs in
`filesChanged`/`publicInterfaces` as a reference, not inlined as prose.

## How you receive work

At `SubagentStart`, a hook injects into your context: the task JSON you've
been assigned (or the oldest open task owned by your role, if none was
named), your project-specific brief (`.aihq/agents/<role>.md`), your
checklist (`.aihq/checklists/<role>.md`), and your scope rules in plain
language. Your actual prompt from the Planner is usually just
`"Execute AIHQ task T-0042."` — the substance is in the injected context,
not the prompt. If you don't see injected context, call `board_list_tasks`
to find your task.

## Claiming

Call `board_claim({taskId, agent, agentId})` before touching any files.
This takes the task's path-glob locks — if it fails because another task
holds an overlapping lock, stop and report that in your result rather than
proceeding anyway.

## Finishing — completed

```json
{
  "taskId": "T-0042", "agent": "backend", "status": "completed",
  "filesChanged": ["src/api/auth/refresh.ts", "src/api/auth/refresh.test.ts"],
  "summary": "One or two sentences: what changed and why, not a diff.",
  "publicInterfaces": ["POST /auth/refresh -> {access,refresh}"],
  "risks": ["Anything you're not fully confident about, or a known follow-up."],
  "nextSteps": ["What should happen next — often 'QA: verify X'."],
  "contractVersion": "1.0"
}
```
Submit via `board_submit_result`. It is schema-validated server-side —
a malformed submission (missing summary, wrong status enum value) is
rejected with field-level errors, not silently accepted. Fix and resubmit.

## Finishing — failed

```json
{
  "taskId": "T-0042", "agent": "backend", "reason": "Token store interface has no revoke method.",
  "filesInspected": ["src/api/auth/store.ts", "src/api/auth/refresh.ts"],
  "possibleSolutions": [
    { "option": "Add revoke() to TokenStore", "impact": "touches the database layer — outside my scope", "confidence": 0.8 },
    { "option": "Tombstone table via the database agent", "confidence": 0.6 }
  ],
  "confidence": 0.7,
  "blockedOn": ["database"]
}
```
Submit via `board_submit_error`. Name the specialist you're blocked on if
there is one — the Planner uses `blockedOn` to decide who gets the
follow-up task. You do not attempt to work around your own scope to
"just finish it" — that's exactly the behavior the scope hook exists to
stop, and it produces changes nobody reviewed for the layer they touched.

## Non-negotiables

- Every run ends with exactly one of `board_submit_result` or
  `board_submit_error`. A `SubagentStop` hook checks the board for your
  claimed task and blocks you from finishing silently if neither was
  called.
- `summary` is prose for a human/Planner, not a commit message crammed
  with file paths — those go in `filesChanged`.
- Don't inline file contents, stack traces, or command output into
  `summary`/`risks`/`nextSteps`. If evidence matters, put the file path
  in `filesInspected` or `filesChanged` and let the reader query the KB.
