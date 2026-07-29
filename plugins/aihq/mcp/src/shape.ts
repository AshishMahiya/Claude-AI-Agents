import type { ToolResultMeta } from "./types.js";

// Every tool response is shaped through here so nothing accidentally dumps
// a whole file or an unbounded list into a subagent's context.

export const DEFAULT_BUDGET = 1200;
export const MAX_BUDGET = 4000;

export function approxTokens(s: string): number {
  return Math.ceil(s.length / 4);
}

export function clampBudget(requested?: number): number {
  if (!requested || requested <= 0) return DEFAULT_BUDGET;
  return Math.min(requested, MAX_BUDGET);
}

export function truncateToBudget(text: string, budgetTokens: number): { text: string; truncated: boolean } {
  const limitChars = budgetTokens * 4;
  if (text.length <= limitChars) return { text, truncated: false };
  return { text: text.slice(0, limitChars) + "\n…(truncated, raise `budget` or narrow the query)", truncated: true };
}

export function paginate<T>(items: T[], cursor: string | undefined, pageSize: number): { page: T[]; nextCursor?: string } {
  const start = cursor ? Math.max(0, parseInt(cursor, 10) || 0) : 0;
  const page = items.slice(start, start + pageSize);
  const nextCursor = start + pageSize < items.length ? String(start + pageSize) : undefined;
  return { page, nextCursor };
}

export function envelope<T>(data: T, opts: { truncated?: boolean; cursor?: string; cacheHit?: boolean; indexRev: number; stale?: boolean }): {
  ok: true;
  data: T;
  meta: ToolResultMeta;
} {
  const tokensApprox = approxTokens(JSON.stringify(data));
  return {
    ok: true,
    data,
    meta: {
      tokensApprox,
      truncated: !!opts.truncated,
      cursor: opts.cursor,
      cacheHit: opts.cacheHit,
      indexRev: opts.indexRev,
      stale: opts.stale,
    },
  };
}

export function errorEnvelope(message: string, indexRev = 0): { ok: false; error: string; meta: ToolResultMeta } {
  return { ok: false, error: message, meta: { tokensApprox: approxTokens(message), truncated: false, indexRev } };
}
