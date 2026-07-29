# Token model

This page is where benchmark numbers belong once they exist. It is
intentionally not filled with invented figures — a token-optimization
framework that fabricates its own headline metric would defeat its own
premise.

## What actually saves tokens

1. **Per-subagent context isolation.** Even with zero MCP tooling, a
   specialist's file reads never enter the Planner's or another
   specialist's context window. This is free — it's how Claude Code
   subagents already work — and it's the largest lever.
2. **The KB replacing re-reads for orientation.** `index_get_file(mode:
   "outline")`, `index_get_module`, `search_find_relevant_code`, and
   cached `arch_get_*` summaries answer "what is this / where is that /
   how is this normally done" without opening files. See
   `skills/context-discipline`.
3. **Content-addressed caching.** A module or architecture summary,
   written once via `cache_put_summary`, is served from cache until its
   member files' hashes actually change — not re-derived every time it's
   asked.

## What can cost more tokens

Six agents × fresh context × `CLAUDE.md` × preloaded skills × MCP tool
descriptions is real fixed overhead per spawn. For a one-file, one-layer
fix, dispatching through the Planner and a specialist costs *more* than
just making the edit directly. This is why `agents/planner.md` states a
direct-vs-delegate rule as its first responsibility, not an afterthought —
delegate only when work spans more than one module or layer.

## Measuring it honestly

- `metrics_report` gives files-read, tool mix, and cache-hit-ratio from
  real counters — no estimation involved there.
- Its token column is explicitly labeled `approx` (`bytesOut / 4`), because
  hooks do not receive real token counts. Use `/cost` or an OTel export for
  the actual number when it matters.
- The intended benchmark (not yet run): the same 5 realistic questions
  against a real project, once with AIHQ's KB available and once without,
  token cost recorded both times. Until that exists here as data, treat
  the token thesis as a design argument, not a proven result.
