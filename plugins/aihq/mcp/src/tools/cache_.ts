import { z } from "zod";
import { tool } from "../registry.js";

export const cacheTools = [
  tool({
    name: "cache_get_summary",
    namespace: "cache",
    description: "Get a cached summary by its content-addressed key (sha256 of file content, or a module/architecture cascade key).",
    inputSchema: { key: z.string(), kind: z.enum(["file", "module", "architecture"]) },
    handler: (args, { cache }) => {
      const found = cache.get(args.key);
      if (!found || found.kind !== args.kind) return { found: false };
      return { found: true, summary: found.summary, createdAt: found.createdAt };
    },
  }),

  tool({
    name: "cache_put_summary",
    namespace: "cache",
    description: "Store a prose summary an agent just wrote, keyed by content hash, so future calls skip re-deriving it. This is the actual token win of the KB.",
    inputSchema: { key: z.string(), kind: z.enum(["file", "module", "architecture"]), summary: z.string().min(1), model: z.string().optional() },
    handler: (args, { cache }) => {
      cache.put({ key: args.key, kind: args.kind, summary: args.summary, model: args.model, createdAt: new Date().toISOString() });
      return { ok: true };
    },
  }),

  tool({
    name: "cache_invalidate",
    namespace: "cache",
    description: "Drop a cached summary by key, or clear everything with scope:'all'.",
    inputSchema: { key: z.string().optional(), scope: z.enum(["key", "all"]).default("key") },
    handler: (args, { cache }) => {
      if (args.scope === "all") {
        cache.invalidateAll();
        return { ok: true, cleared: "all" };
      }
      if (!args.key) return { error: "key required unless scope:'all'" };
      cache.invalidate(args.key);
      return { ok: true, cleared: args.key };
    },
  }),

  tool({
    name: "cache_stats",
    namespace: "cache",
    description: "Hit/miss counters for this server session — the real cache-hit-ratio metric.",
    inputSchema: {},
    handler: (_args, { cache }) => cache.stats(),
  }),
];
