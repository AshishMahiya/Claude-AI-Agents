---
description: Force an incremental re-index of the project (files, modules, search)
argument-hint: [path prefix, optional]
---

Call `index_refresh` (with `paths` from $ARGUMENTS if given, otherwise the
whole project). Report `scanned`/`changed`/`durationMs` from the result.
This is normally unnecessary — `SessionStart` already flags a stale index
— but is useful right after a large external change (e.g. a branch switch
or a bulk edit made outside Claude Code).
