---
description: Upgrade this project's generated AIHQ artifacts to match the installed plugin version, preserving user edits
argument-hint: (no arguments)
---

Run as the Planner. Regenerate every AIHQ-generated artifact
(`.aihq/agents/*.md`, `.aihq/checklists/*.md`, `.aihq/config.json`,
`.aihq/scopes.json`, the `CLAUDE.md` AIHQ section) using the same
generation logic as `bootstrap-project`'s `generation-manifest.md`, but
apply the merge-safety rule instead of overwriting blindly:

**Markdown files (marker regions):** for each `<!-- AIHQ:BEGIN id=... kind=generated v=... hash=sha256:... -->` region, recompute the hash of the
region's current content. If it matches the recorded hash, the user never
touched it — replace freely and record the new hash. If it differs, the
user hand-edited it — leave the file alone, write the newly-generated
version to `<file>.aihq-new`, and add a row to `.aihq/sync-report.md`
describing what would have changed. Content outside markers, and anything
inside an `AIHQ:KEEP` region, is never touched regardless.

**JSON files (generated/overrides split):** only ever overwrite the
`generated` key; `overrides` is never touched by sync. Readers already
deep-merge `overrides` over `generated`, so this is safe to do
unconditionally.

**Config version bump:** if `.aihq/config.json`'s `frameworkVersion` is
behind the installed plugin's version, look for
`templates/migrations/<from>-<to>.md` and apply any declarative migration
steps it lists (add key, rename key, add checklist item) before
regenerating. Migrations are additive-first — never delete user content,
only ever report what an addition would change if it conflicts.

Finish by calling `hq_reload` and presenting `.aihq/sync-report.md` (or "no
conflicts, everything current" if it's empty) to the user.
