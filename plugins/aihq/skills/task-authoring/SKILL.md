---
name: task-authoring
description: How the Planner writes a well-formed AIHQ task. Load before calling board_create_task, or when a task seems to be producing vague or unvalidatable results.
---

# Writing a good AIHQ task

A task is the entire briefing a specialist gets — they see no other
context from this conversation. Vague tasks produce vague results that you
then can't validate. Specific tasks are the actual mechanism that keeps
context small without losing quality.

## Fields that matter most

- **`goal`** — one sentence, concrete, action-oriented. "Add refresh-token
  rotation to the auth endpoint", not "improve auth".
- **`businessContext`** — the *why*, one or two sentences. This is often
  the only thing that lets a specialist make a judgment call correctly
  without asking you back.
- **`acceptanceCriteria`** — the actual contract. Write these as things
  that can be checked against a result, not aspirations. "Old token
  rejected after reuse" is checkable; "auth is more secure" is not. This
  is what `board_validate` hands back to you for adjudication — if you
  can't imagine how you'd check a criterion against `filesChanged` +
  `summary`, rewrite it.
- **`requiredFiles`** — only if you already know specific files matter
  (e.g. from a prior task's `nextSteps`). Leave empty rather than
  guessing; the specialist has KB tools to find the right files.
- **`locks`** — path globs this task needs exclusive access to. Set these
  whenever two in-flight tasks could plausibly touch the same files;
  `board_claim` will refuse a conflicting claim, which is the point.
- **`validationSteps`** — commands QA (or you) run to check the result,
  usually copied from the owning agent's brief (`config.commands`).

## Sizing

One task should be completable by one specialist in one focused run.
If a goal actually spans two layers (e.g. "add a settings page" that
needs a new API endpoint and new UI), that's two tasks with a
dependency between them (`dependencies: ["T-0041"]`), not one task
assigned to whichever agent you picked first.

## Before creating the task

Check `board_list_tasks` for anything already open on the same
files/module — don't duplicate work or create a lock conflict you'll
just have to resolve later.
