# Troubleshooting

**`/mcp` doesn't show `kb` connected.**
Check `plugins/aihq/mcp/dist/aihq-kb.mjs` exists and `node
plugins/aihq/mcp/dist/aihq-kb.mjs` runs without error from a terminal
(it should hang waiting on stdin — that's correct for a stdio server, Ctrl-C
to exit). If it's missing, the plugin install may have failed to include
the bundle, or it needs rebuilding — see the repo's CI workflow for the
build step.

**Only 2-3 tools show up (`hq_status`, `hq_bootstrap_probe`, `hq_reload`).**
That means the project hasn't adopted AIHQ yet — `.aihq/` doesn't exist.
Run `/aihq:init`.

**A specialist keeps getting denied on a file it should own.**
Check `.aihq/scopes.json` for that role's `read`/`write`/`deny` globs
against the actual path. If the project's layer layout doesn't match what
bootstrap inferred (e.g. code moved to a new top-level directory since
init), run `/aihq:sync` to regenerate scopes from the current
`.aihq/config.json → layers`, or hand-edit the `overrides` section of the
relevant generated file — `overrides` always wins and is never touched by
sync.

**A specialist's Bash command was denied unexpectedly.**
Expected for anything not on that role's `bashAllowlist` in
`.aihq/scopes.json` that also touches a path outside its scope. See
[`enforcement.md`](enforcement.md) — this is the documented Bash leak's
mitigation, not a bug. Add the command prefix to the allowlist if it's
legitimately needed.

**Bootstrap didn't ask about frontend/backend/database languages.**
This should never happen — the question is unconditional in
`skills/bootstrap-project/SKILL.md` Phase 1.5, regardless of detection
confidence. If it was skipped, something is following a shortcut instead
of the skill; re-run `/aihq:init` and if it's skipped again, that's a bug
in the skill, not intended behavior.

**Index seems stale after a branch switch or external edit.**
Run `/aihq:reindex`. `SessionStart` already flags an index older than 30
minutes, but won't catch every case (e.g. edits made in the same session
window).

**A committed `dist/aihq-kb.mjs` looks out of date with `src/`.**
CI rebuilds and diffs the bundle's hash on every push specifically to catch
this — if it's stale in a checked-out branch, run
`npm --prefix plugins/aihq/mcp run build` and commit the result.

**`CLAUDE.md` has grown very large.**
Every line in a project's `CLAUDE.md` is paid by every subagent spawn.
`/aihq:doctor` flags this; keep the AIHQ section within its generated
markers rather than expanding it, and move anything else into
`.aihq/knowledge/` where only the KB tools that need it will surface it.
