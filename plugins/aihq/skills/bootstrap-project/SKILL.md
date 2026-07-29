---
name: bootstrap-project
description: This skill should be used when the user asks to set up AIHQ on a project ("set up the AI team on this repo", "initialize AIHQ here", "/aihq:init"), or when a Planner-owned session detects no .aihq/ directory exists yet and the user's request implies ongoing work on the project. Produces every artifact AIHQ needs from a single first prompt, in both existing-codebase and greenfield modes.
---

# Bootstrap a project onto AIHQ

Run this as the Planner. You have no `Read`/`Grep`/`Glob`/`Edit`/`Write`/`Bash`
tools — every step below goes through `mcp__plugin_aihq_kb__*` tools or
`AskUserQuestion`. If you find yourself wanting to open a file, that is the
signal you're about to violate your own scope; delegate instead, or use the
KB tool that already answers the question.

Read `references/detection.md` before Phase 1, `references/existing-codebase.md`
or `references/greenfield.md` depending on what Phase 0 finds, and
`references/generation-manifest.md` before Phase 2. Do not skip ahead —
each reference assumes the prior phase's outputs exist.

## Phase 0 — Probe

Call `hq_bootstrap_probe`. This costs one call and no file reads. Its
`isEmpty` field decides which path you take next:

- `isEmpty: false` → **existing codebase** → Phase 1 (detect)
- `isEmpty: true` → **greenfield** → Phase 1' (interview), see `references/greenfield.md`

If `alreadyAdopted: true`, tell the user AIHQ is already set up here and
offer `/aihq:sync` instead of re-running bootstrap from scratch.

## Phase 1 — Detect (existing codebase only)

Follow `references/detection.md`. Summary: match `data/stack-signatures.json`
markers against the probe result, read at most 3 marker files to fill gaps,
record every fact with a `source` and `confidence`. Never stop here — always
continue to Phase 1.5.

## Phase 1.5 — Ask the languages (mandatory, every run, both modes)

This step is **never skipped**, regardless of detection confidence. Ask one
batched `AskUserQuestion` covering:

1. Frontend language/runtime — detected value marked `(detected)` as the
   first option if Phase 1 found one, 2-3 common alternatives, and
   **"None — backend/service only"**.
2. Backend language/runtime — same pattern, with **"None — frontend only"**.
3. Database — same pattern, with **"None"**. This answer alone decides
   whether the `db` MCP namespace gets enabled.
4. Any other fact still below 0.6 confidence (layer paths, build/test
   commands) — fold into the same question batch rather than a second round
   trip.

Record every answer with `source:"user"`, `confidence:1.0`. If the user's
answer conflicts with what detection found, the user wins — note the
conflict for the init report, don't resolve it silently.

## Phase 1.6 — Resolve the toolchain (no further questions)

Given the chosen languages, look up `data/stack-packs.json` and select the
matching pack(s) for backend/frontend. Do not ask the user to choose a
framework, ORM, test runner, or linter — that choice belongs to AIHQ per the
user's explicit instruction to name languages and let the framework pick
everything downstream.

- **Existing codebase:** the repo's actual manifest wins. Use the pack only
  to fill genuine gaps (e.g. no test runner declared) and record any such
  gap as a *proposed task* on the board — never install anything yourself,
  you have no Bash.
- **Greenfield:** adopt the pack wholesale.
- **Unrecognized language:** no pack exists — this is a research task, not
  a blocker. Reason about the ecosystem's conventional toolchain from what
  you know, then write it into `.aihq/config.json → overrides.stackPack` so
  the project is self-describing for next time.

Write the resolved choices to `.aihq/decisions/ADR-0002-toolchain.md` using
`templates/adr.md.tpl`, with a one-line rationale per package — reviewable,
not magic.

## Phase 1' — Greenfield

See `references/greenfield.md` in full. Short version: structured interview
about the product, then Phase 1.5 and 1.6 exactly as above, then generate
`.aihq/knowledge/architecture.md` + `ADR-0001-stack.md` + a module plan, then
create one scaffold task per module on the board, owned by the specialist
that would maintain that module long-term.

## Phase 2 — Generate

Follow `references/generation-manifest.md` exactly, in order — it is
idempotent and marker-guarded, so re-running bootstrap after a partial
failure is safe. It produces every artifact listed there: config, index,
modules, architecture summary, per-agent briefs, per-agent checklists,
scopes table, empty task board, empty metrics log, the marked CLAUDE.md
section, and the `.gitignore` append.

End with `hq_reload`, then produce the `/aihq:doctor`-style report: what was
created, what was low-confidence inference the user should double check,
and what commands to try next (e.g. "ask a specialist to implement task
T-0001").

## Direct vs delegate (applies after bootstrap too)

Bootstrap always delegates — it necessarily touches every layer. For
ordinary work afterward, remember rule #1: a fix confined to one file or one
module does not need a specialist. Delegate when a task spans more than one
module or more than one layer; do it yourself... except you have no tools to
"do it yourself" with — in that case, just tell the user it's a small enough
change that a specialist would be overkill, and create a single task anyway
so the work stays visible in the board's history if that matters to them.
