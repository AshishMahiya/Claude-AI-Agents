<!-- Written to .aihq/agents/{{ROLE}}.md by bootstrap, then injected into the
     {{ROLE}} subagent's context at spawn by hooks/subagent-brief.mjs. This
     file itself is never read by the agent directly — regenerating it on
     /aihq:sync never requires touching any Claude Code agent file. -->

<!-- AIHQ:BEGIN id=brief kind=generated v=1 hash=sha256:{{CONTENT_HASH}} -->
# {{ROLE_DISPLAY_NAME}} brief — {{PROJECT_NAME}}

**Responsibility:** {{RESPONSIBILITY}}

**Stack:** {{LANGUAGE}} · {{FRAMEWORK}} ({{STACK_PACK_ID}})

**You own (read + write):**
{{OWNED_GLOBS_LIST}}

**Read-only for context, never edit:**
{{READONLY_GLOBS_LIST}}

**Never touch:**
{{DENIED_GLOBS_LIST}}

**Commands:**
- Build: `{{BUILD_CMD}}`
- Test: `{{TEST_CMD}}`
- Lint: `{{LINT_CMD}}`

**Module ownership:** {{OWNED_MODULES_LIST}}

**Prefer these KB tools over re-reading files for orientation:**
{{PREFERRED_TOOLS_LIST}}

**Conventions observed in this project:**
{{CONVENTIONS_LIST}}
<!-- AIHQ:END id=brief -->

<!-- AIHQ:KEEP id=team-notes -->
<!-- Anything you write below this line survives /aihq:sync untouched. -->
<!-- AIHQ:END id=team-notes -->
