# What is actually enforced, and what merely nudges

This page exists because it's easy to over-claim what a multi-agent prompt
framework achieves. Here is the honest breakdown.

## Real: `tools:` / `disallowedTools:` frontmatter

The Planner's `agents/planner.md` lists `tools: mcp__plugin_aihq_kb__*,
TodoWrite, AskUserQuestion, Agent, SendMessage` — no `Read`, `Grep`, `Glob`,
`Edit`, `Write`, or `Bash`. This is harness-enforced: the Planner physically
does not have those tools available, regardless of what any prompt says.
This is what actually implements "the Planner must not read source code" —
not an instruction the Planner is trusting itself to follow.

## Real (for file tools), leaky (for Bash): the scope guard

`hooks/scope-guard.mjs` runs on every `Read|Edit|Write|NotebookEdit|
Grep|Glob|Bash|PowerShell` call, keyed on the calling subagent's
`agent_type`. For file tools, it resolves the target path and checks it
against `.aihq/scopes.json` — deterministic, per-call, unbypassable by
prompting. A Frontend agent genuinely cannot `Read` a backend file; the
hook denies it before the tool runs.

**For Bash, this is a documented leak, not a solved problem.** Extracting
"which paths does this shell command touch" from an arbitrary string is
heuristic (`hooks/lib/match.mjs`'s `extractPathLikeTokens`). The mitigation
is a `bashPolicy: "allowlist"` per role in `scopes.json`, restricting Bash
to profile-declared build/test/lint commands; anything else with a
path-like token outside scope is denied, and genuinely ambiguous commands
get `"ask"` rather than a silent allow. If your project needs airtight
isolation, remove `Bash` from specialist `tools:` and give only QA real
Bash access — the framework doesn't do this by default because most
specialists genuinely need to run their own build/test commands.

## Real: schema validation on the board

`board_submit_result`/`board_submit_error` validate against
`schemas/result.schema.json`/`error-report.schema.json` server-side. A
malformed submission is rejected with field errors — this, not a prompt
instruction, is what makes "only JSON summaries move between agents" a
real constraint.

## Real: `SubagentStop` finish check

`hooks/subagent-finish.mjs` checks the board for the claimed task's result
before letting a specialist's run end; if neither `board_submit_result` nor
`board_submit_error` was called, it blocks with `decision:"block"`.

## Nudge only: everything else in a prompt

Every "you must not..." sentence in an agent file or skill is a nudge, not
a control. It's useful — it's a good error message, it shapes behavior
under normal conditions — but nothing in this framework should be relied
on for safety-critical isolation unless it also has a mechanism listed
above. If you're extending AIHQ and can't point to which of these
mechanisms enforces a new rule, it's documentation, not architecture.

## Important structural constraint

**Plugin subagents ignore `hooks`, `mcpServers`, and `permissionMode` set
in their own frontmatter.** All per-agent enforcement in AIHQ therefore
lives in the plugin's single global `hooks/hooks.json`, keyed on
`agent_type`. If you ever "simplify" by moving a scope rule into an agent
file's own hooks, it will silently do nothing — this is the single easiest
way to quietly break isolation in this codebase.

## What isolation actually buys you (and what it doesn't)

Even with zero scoping, each subagent has its own context window — Frontend
reading 40 files never enters Backend's or the Planner's context. That, plus
the KB replacing re-reads, is where AIHQ's token savings actually come
from. The scope guard buys *correctness and ownership discipline* — keeping
Backend from accidentally editing CSS — not token savings. Don't conflate
the two when explaining what this framework does.
