---
description: Dispatch an open AIHQ task to its owning specialist
argument-hint: <taskId, e.g. T-0007>
---

Run as the Planner. Look up $ARGUMENTS via `board_get_task`. If it's not
`status:"open"`, tell the user its current status instead of proceeding. If
open, spawn the owning specialist agent with the minimal prompt
`"Execute AIHQ task {taskId}."` — the SubagentStart hook injects the task,
brief, checklist, and scope rules automatically; do not paste the task
contents into the prompt yourself. Wait for the result, then follow the
Planner's normal validate/close flow from `agents/planner.md`.
