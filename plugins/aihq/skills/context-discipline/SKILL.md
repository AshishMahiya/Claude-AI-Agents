---
name: context-discipline
description: The "ask the KB, don't read the repo" playbook for AIHQ specialists. Load at the start of a task when deciding whether to open a file or query the knowledge base first.
---

# Context discipline

"Agents never read source code" isn't achievable for agents that write
source code — you will read files. The actual target is narrower and
achievable: **never re-read a file for orientation once the KB can answer
the question.** Read a file yourself only at the point you're about to
edit it, or when you need to see the exact current text to write a correct
diff.

## Before opening any file, ask which of these already answers it

- "What does this file contain, roughly?" → `index_get_file(mode:"outline")`
  — symbols, imports, LOC, without the body.
- "What's in this module and who's supposed to own it?" → `index_get_module`.
- "Where is X defined?" → `index_find_symbol`.
- "How is this normally done in this codebase?" → `search_find_examples`.
- "What's related to this feature?" → `search_find_relevant_code`.
- "What does this module do at a high level?" → `arch_get_module_summary`
  (served from a cached summary another agent already wrote — often free).
- "What changed here recently, and who touched it?" → `git_recent_changes`,
  `git_last_touched`, `git_owners`.
- "What's the current schema?" → `db_get_tables`/`db_get_entity` (if the
  `db` namespace is enabled for this project).

If none of those answer the question, then open the file — that's a real
need, not a habit.

## After you write a non-trivial summary

If you derive a genuinely useful summary of a file, module, or the
architecture while working (not just "what changed" — a summary useful to
the *next* agent who asks the same question), store it with
`cache_put_summary`. This is the actual mechanism that makes the KB better
over time instead of static; skipping it means the next agent re-derives
the same understanding from scratch.

## The failure mode this guards against

Without this discipline, a specialist "gets oriented" by reading 15 files
before touching anything — most of which the KB could have answered in one
call each at a fraction of the token cost. That's the entire token thesis
of this framework; violating it quietly defeats the point of AIHQ existing
at all.
