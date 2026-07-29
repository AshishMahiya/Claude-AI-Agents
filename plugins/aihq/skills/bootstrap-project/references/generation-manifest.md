# Generation manifest (Phase 2)

Ordered, idempotent, marker-guarded. Re-running this after a partial
failure must be safe — check whether a step's output already exists with
the current content hash before rewriting it.

1. **`.aihq/config.json`** — render `templates/config.json.tpl` with the
   resolved profile: stack facts, layer globs, module rules, enabled
   namespaces (`db` only if a database was chosen), commands, ignore rules,
   resolved stack pack ids.

2. **`index_refresh`** — call it with no arguments. This builds the file
   index, module records, and lexical search index in one call, entirely
   server-side. Zero file content enters your context for this step.

3. **`.aihq/knowledge/modules.json`** — already written by `index_refresh`
   (mechanical `generated.modules`). Your job is only to add `purpose` and
   `owner` per module into `overrides.modules`, using `index_get_module`
   (names only — `publicApis`, not bodies) to judge purpose. Don't call
   `index_get_file` for this; module names and public API names are enough
   signal.

4. **`.aihq/knowledge/architecture.md`** — one paragraph per layer plus a
   short "hot spots" note (modules with the most dependents, from
   `arch_get_dependency_graph`). Once written, store it via
   `cache_put_summary(kind:"architecture", key:<architectureCascadeKey>)`
   so `arch_get_overview` serves it from cache thereafter — call
   `arch_get_overview` once first to get the exact key it expects.

5. **`.aihq/agents/<role>.md`** per roster role — render
   `templates/agent-brief.md.tpl` per `data/agent-registry.json`, filling
   scope globs from the layer globs, commands from `config.commands`,
   module ownership from step 3.

6. **`.aihq/checklists/<role>.md`** per roster role — render
   `templates/checklist.md.tpl` from `data/checklist-library.json` items
   tagged `role:<role>`, filtered by this project's stack facts (an item
   tagged `stack:typescript` only appears if the resolved language is
   TypeScript; `stack:has-db` only if a database was chosen).

7. **`.aihq/scopes.json`** — the machine-readable table
   `hooks/scope-guard.mjs` reads. One entry per role: `read`/`write`/`deny`
   globs (same source as the briefs, just structured for the hook instead
   of prose) and `bashPolicy` with an allowlist built from
   `config.commands`.

8. **`.aihq/board/index.json`** + empty `board/tasks/` — only create if
   absent; never overwrite an existing board.

9. **`.aihq/metrics/runs.jsonl`** — create empty if absent.

10. **`CLAUDE.md`** — insert `templates/CLAUDE.section.md.tpl` between its
    own markers. If a `CLAUDE.md` already exists without AIHQ markers,
    append the section; never touch content outside the markers. Keep it
    at the template's length — do not expand it, it is loaded into every
    subagent.

11. **`.gitignore`** — append `.aihq/cache/` if not already present.

12. **Finish** — call `hq_reload`, then write the init/doctor report:
    what was created, which facts came from low-confidence inference
    (flag anything the user should double-check), and 2-3 concrete next
    actions (e.g. "T-0001 through T-0004 are ready for their owning
    specialists").
