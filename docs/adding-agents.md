# Adding a new agent

Two levels, depending on whether the role is generic enough to belong in
the framework or specific to one project.

## Project-specific role (most common): `/aihq:add-agent`

Run `/aihq:add-agent <role> [responsibility]`. This updates three things
together — never do just one by hand, or the hook enforcement and the
Planner's roster will disagree with each other:

1. A registry entry in `.aihq/config.json → overrides.agents` (same shape
   as `data/agent-registry.json`): scope (read/write/deny globs or layer
   names), `bashPolicy`, `tools`, `namespaces`, `checklist` tag.
2. Checklist items in `.aihq/config.json → overrides.checklistItems`,
   tagged with the new role.
3. A real ~15-line agent file at `.claude/agents/aihq-<role>.md`, rendered
   from `templates/project-agent.md.tpl`. This is the one AIHQ-related
   file meant to be hand-edited afterward — it's the exception to "agents
   stay generic in the plugin," because a project-specific role has no
   reason to exist in the plugin for other projects.

No hook changes are required. `scope-guard.mjs` and `subagent-brief.mjs`
are both driven entirely by `agent_type` → `.aihq/scopes.json` lookup, and
the Planner reads its roster from config rather than a hardcoded list.
That's what makes this cheap.

## Framework-level role (rare): a data PR to this repo

If a role is generic enough that most projects would want it (the source
plan's "Future Agents" list — DevOps, Performance, Accessibility, Release,
Localization, ...), add it to `data/agent-registry.json` and
`data/checklist-library.json` instead, following the same shape as the
existing six roles. If it needs a genuinely different system prompt (not
just a different scope), add `agents/<role>.md` by hand, following the
pattern in the existing six files: state what the role owns, what it must
not touch and why the hook will stop it, and end with the
`agent-protocol`/`context-discipline` finishing instructions every
specialist shares.

Security shipped as one of the core seven specifically because it needs
cross-cutting read scope (a vulnerability doesn't respect module
boundaries) that doesn't fit the "one layer, one role" pattern the other
five follow — that's the bar for "this belongs in the framework, not as a
project add-on."
