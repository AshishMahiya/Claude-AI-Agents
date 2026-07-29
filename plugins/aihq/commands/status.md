---
description: Show the AIHQ task board — open, in-progress, blocked, done
argument-hint: (no arguments)
---

Call `board_list_tasks` (no filter) and `hq_status`. Present a compact
summary grouped by status, showing taskId, goal, and ownerAgent per row.
For any `blocked` task, call `board_validate` and surface the
`errorReport.reason` so the user knows what's actually stuck without
having to ask. Keep this to a scannable table — this command exists so
the user never has to open `.aihq/board/` by hand.
