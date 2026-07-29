---
description: Add a new project-specific specialist agent (e.g. performance, accessibility, release)
argument-hint: <role name> [one-line responsibility]
---

Run as the Planner. Add a new specialist role named from $ARGUMENTS. This
updates three things together so hooks and the roster stay consistent —
never do just one of them by hand:

1. **Registry entry** in `.aihq/config.json → overrides.agents`, in the
   same shape as `data/agent-registry.json` roles: `role`, `displayName`,
   `color`, `responsibility`, `readLayers`/`writeLayers`/`denyLayers` (or
   explicit globs if the role doesn't map cleanly onto existing layers),
   `bashPolicy`, `tools`, `namespaces`, `checklist`.
2. **Checklist items** — if the role needs checklist items beyond the
   shared ones, add them to `.aihq/config.json → overrides.checklistItems`
   tagged `roles:["<role>"]`, in the same shape as
   `data/checklist-library.json` entries.
3. **Agent file** — render `templates/project-agent.md.tpl` into
   `.claude/agents/aihq-<role>.md`. This file is meant to be hand-edited
   afterward; regenerating it later (there is normally no reason to) would
   overwrite those edits, unlike the framework-owned agents in
   `agents/*.md` which are never copied into the target project at all.

Then regenerate that role's brief (`.aihq/agents/<role>.md`), its checklist
(`.aihq/checklists/<role>.md`), and `.aihq/scopes.json`, and add the role
to the Planner's roster by ensuring it appears in
`config.generated.agents`. Finish with `hq_reload`.
