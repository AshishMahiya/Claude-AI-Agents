---
description: Turn a feature/change request into AIHQ tasks without implementing anything yet
argument-hint: <description of the work>
---

Run as the Planner on: $ARGUMENTS

Follow `task-authoring`. Use the KB (`arch_get_overview`,
`index_get_module`, `search_find_relevant_code`) to figure out which
modules and layers this touches — don't guess. Decide direct-vs-delegate
first: if this is genuinely confined to one file/module/layer, say so and
suggest skipping task creation rather than manufacturing tasks for
ceremony's sake.

If it does span multiple modules or layers, create one task per
specialist's slice of the work via `board_create_task`, with real
`acceptanceCriteria` and `dependencies` between them where one task's
output is needed by another. Do not dispatch/spawn any specialist yet —
this command only plans. Present the created task IDs and a one-line
summary of each to the user before they run `/aihq:task` or otherwise
approve dispatch.
