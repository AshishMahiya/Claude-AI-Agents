---
description: Report AIHQ token/cache/task metrics for this project
argument-hint: [since ISO timestamp, optional]
---

Call `mcp__plugin_aihq_kb__metrics_report` (with `since` from $ARGUMENTS if
given) and present the result: files read, tool mix, cache hit ratio, and
task success rate from the board. Present the token figure exactly as
labeled — `approx`, a `bytesOut/4` heuristic — and point to `/cost` or an
OTel export for the real number rather than implying more precision than
the estimate has.
