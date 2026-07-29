# AIHQ architecture

AIHQ implements the "AI software company" model: a **Planner** that
coordinates focused **specialist agents**, backed by a single **MCP
knowledge-base server** that answers questions about a project so agents
stop re-reading files to get oriented. Only JSON summaries move between
agents — never conversations, logs, or whole files.

## Packaging

This repo is a marketplace (`.claude-plugin/marketplace.json`) containing
one plugin, `plugins/aihq/`. Only the plugin subdirectory is copied into a
user's plugin cache on install — docs, CI, and the MCP server's TypeScript
source stay out of it. The MCP server is authored in TypeScript and shipped
as a single committed, zero-runtime-dependency bundle
(`plugins/aihq/mcp/dist/aihq-kb.mjs`), because a plugin install is a `git
clone` with no `npm install` step. See [`enforcement.md`](enforcement.md)
for what plugin subagents can and can't carry from their own frontmatter.

## The MCP server

One stdio server, one `.mcp.json` entry, gated tool namespaces:

- **Not adopted** (`no .aihq/`): exposes only `hq_status` and
  `hq_bootstrap_probe`.
- **Adopted**: exposes namespaces listed in `.aihq/config.json`'s
  `namespaces` — `index`, `arch`, `search`, `cache`, `git`, `docs`,
  `board`, `metrics`, plus `db` only when a database was declared.
  `hq_reload` re-reads config and updates the exposed tool set without
  restarting Claude Code.

Every tool response is shaped: capped to a token budget (default 1200,
max 4000), never a whole file body except for genuinely small files.
Persistence lives inside the target project under `.aihq/cache/`
(gitignored): a file index (`files.jsonl`), content-addressed summaries
(SHA256-keyed, cascading — a file's hash invalidates only that file, a
module's cascade key is the sorted hash of its member files, architecture's
cascade key is the sorted hash of all module keys), and a hand-written
BM25 lexical index over identifiers, paths, and agent-written summaries.

Symbol and import extraction is deliberately not a real parser: per-
extension regex rules in `data/symbol-rules.json` and
`data/import-rules.json` cover ~15 languages, plus a generic fallback for
anything else. Adding a language is a data edit, not a code change — that
is the actual language-agnostic guarantee, not an absence of per-language
logic anywhere.

## Bootstrap

`/aihq:init` (or natural language) runs the Planner through
`skills/bootstrap-project`: probe → detect (existing code) or interview
(greenfield) → a **mandatory** frontend/backend/database language question,
every run, regardless of detection confidence → toolchain resolution from
`data/stack-packs.json` (the user names languages, AIHQ picks everything
downstream) → generation of every artifact under `.aihq/` plus a small
marked section in `CLAUDE.md`. See
[`skills/bootstrap-project/SKILL.md`](../plugins/aihq/skills/bootstrap-project/SKILL.md)
for the exact phase-by-phase procedure.

The six core specialist agents (frontend, backend, database, qa, docs,
security) are **not** copied into the target project's `.claude/agents/`.
They stay generic in the plugin; a `SubagentStart` hook injects the
project-specific brief, checklist, current task, and scope rules at spawn
time. This is what makes framework upgrades not require touching every
project — see [`adding-agents.md`](adding-agents.md).

## Task board and contract

See [`agent-protocol.md`](agent-protocol.md).

## Enforcement

See [`enforcement.md`](enforcement.md) for what is harness-enforced versus
merely instructed — the honest version, not the aspirational one.

## Build order

The framework was built in phases, each with its own exit test:

1. **P0** — plugin skeleton, committed MCP bundle, core tools only.
2. **P1** — KB core: index, cache, search.
3. **P2** — bootstrap: detection, the mandatory language question,
   toolchain resolution, generation.
4. **P3** — agents, task board, JSON contract.
5. **P4** — enforcement hooks: scope guard, finish-without-submitting
   guard, metrics.
6. **P5** — full roster, checklist library, remaining commands.
7. **P6** — sync/merge-safety, CI, example fixtures.

## Known risks

See the risk list at the end of the implementation plan this repo was
built from — multi-agent overhead can exceed savings for small changes
(mitigated by a documented direct-vs-delegate rule in `agents/planner.md`),
Bash defeats path scoping (documented, not hidden), token counts aren't
visible to hooks (metrics are labeled `approx`), and a committed `dist/`
bundle can rot if CI doesn't catch it (non-negotiable hash check in CI).
