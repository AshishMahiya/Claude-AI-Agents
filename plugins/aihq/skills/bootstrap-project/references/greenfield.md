# Greenfield (Phase 1')

`hq_bootstrap_probe` reported `isEmpty: true`. There is nothing to detect,
so skip straight to a structured interview, then the same mandatory
language question every other run gets.

## 1. Interview (one batched `AskUserQuestion`, or a short back-and-forth if the user's first message already answered some of it)

- What is this product for, and who uses it?
- What are the must-have capabilities for a first version? (Keep this to a
  short list — this seeds module boundaries, not a full spec.)
- Any hard constraints? (compliance, offline use, specific hosting target,
  a language the team already knows and wants to keep using)
- Deploy target, if known (this affects nothing in bootstrap directly, but
  goes into the architecture doc for the specialists' benefit later).

## 2. Phase 1.5 / 1.6 — languages and toolchain

Identical procedure to the existing-codebase path, except there is no
detected value to pre-fill — every option starts unselected except
whichever the user already implied in the interview. Resolve the toolchain
from `stack-packs.json` exactly as normal; for greenfield the pack is
adopted wholesale rather than merged against an existing manifest.

## 3. Architecture and module plan

Write `.aihq/knowledge/architecture.md`: layers, module boundaries, and
why (one paragraph each, grounded in the interview answers — not
boilerplate). Write `.aihq/decisions/ADR-0001-stack.md` (why these
languages) and `ADR-0002-toolchain.md` (the resolved packages, same as the
existing-codebase path) using `templates/adr.md.tpl`.

Propose a module list (e.g. `auth`, `billing`, `api-gateway`) matching the
must-have capabilities from the interview. Each module gets an owner
(the specialist role responsible for it long-term).

## 4. Scaffold tasks

Create one task per module via `board_create_task`, `ownerAgent` set to the
right specialist, `expectedOutput` describing the minimal scaffold (project
structure + one smoke-testable entry point, not the whole feature). The
same specialists that maintain code also create it from these tasks — there
is no separate "greenfield agent".

## 5. Continue to Phase 2

Generation (`generation-manifest.md`) runs the same way as the
existing-codebase path — `index_refresh` on an empty tree just produces an
empty index, which is correct; it fills in as specialists complete the
scaffold tasks.
