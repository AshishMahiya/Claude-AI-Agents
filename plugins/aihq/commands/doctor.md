---
description: Health check for this project's AIHQ setup
argument-hint: (no arguments)
---

Run a health check on this project's AIHQ state:

1. `hq_status` — is `.aihq/` adopted, which namespaces are enabled, index size.
2. `index_stats` — index staleness; if stale, say so and suggest `index_refresh`.
3. Check `.aihq/config.json`'s `frameworkVersion` against this plugin's own
   version; if behind, suggest `/aihq:sync`.
4. Check that `CLAUDE.md`'s AIHQ section is still within its generated
   marker and under roughly 20 lines — flag if the project's `CLAUDE.md`
   has grown past ~150 lines total, since every line is paid by every
   subagent spawn.
5. Check `data/stack-packs.json` entries referenced in
   `config.generated.stackPackIds` for an `updated` date older than ~12
   months; flag as possibly stale and worth a manual toolchain review.
6. List any tasks in the board's `blocked` state and summarize why
   (`board_validate` each one) so the user sees what's stuck.
7. Report low-confidence facts recorded during the original bootstrap, if
   still present in `config.generated`, as things worth double-checking.

Present all of this as a compact table or bullet list — this command
exists so the user never has to inspect `.aihq/` by hand.
