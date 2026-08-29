# AIHQ — an AI software company for Claude Code

AIHQ is a Claude Code plugin that turns the ["Token Optimisation" architecture](docs/architecture.md)
into a working system: a **Planner** agent that never reads source code, a roster of **specialist
agents** (Frontend, Backend, Database, QA, Docs, Security) each scoped to one part of the codebase,
and a single **MCP knowledge-base server** that answers questions about the project so agents stop
re-reading files to get oriented.

It is language-agnostic. On the first prompt in a project it asks which frontend and backend
languages you're using (or "None"), then picks every framework, package, and tool for you from
a declarative pack table — see [`docs/architecture.md`](docs/architecture.md) and
[`docs/agent-protocol.md`](docs/agent-protocol.md) for the full design, and
[`docs/enforcement.md`](docs/enforcement.md) for an honest account of what is actually enforced
versus merely instructed.

## Install

```
/plugin marketplace add AshishMahiya/Claude-AI-Agents
/plugin install aihq
```

## Use

Open (or create) a project in Claude Code and send one prompt, e.g. "set up the AI team on this
repo". The Planner runs `/aihq:init`, asks your frontend/backend/database languages, and generates
everything else itself — project profile, code index, architecture summary, per-agent briefs and
checklists, a task board, and a short marked section in `CLAUDE.md`. See
[`docs/troubleshooting.md`](docs/troubleshooting.md) if something looks off, and
[`docs/adding-agents.md`](docs/adding-agents.md) to add a new specialist later.

## Other plugins in this marketplace

**`remotion-video`** — a skill for building, previewing, and rendering
programmatic videos with [Remotion](https://remotion.dev). Install with
`/plugin install remotion-video` after adding the marketplace above. See
[`plugins/remotion-video/skills/remotion-video/SKILL.md`](plugins/remotion-video/skills/remotion-video/SKILL.md).

## Status

Early build. See the phased build order in [`docs/architecture.md`](docs/architecture.md#build-order).

## License

MIT — see [LICENSE](LICENSE).
