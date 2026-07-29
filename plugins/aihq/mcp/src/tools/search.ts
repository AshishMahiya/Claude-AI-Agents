import { z } from "zod";
import { readFileSync } from "node:fs";
import { tool } from "../registry.js";
import { loadLexicalIndex, bm25Search } from "../store/lexical.js";

export const searchTools = [
  tool({
    name: "search_text",
    namespace: "search",
    description: "Literal/regex text search across indexed files. Returns path:line and the matching line ±1 context, capped.",
    inputSchema: { query: z.string(), glob: z.string().optional(), module: z.string().optional(), maxHits: z.number().int().max(100).default(25) },
    handler: (args, { ctx, index }) => {
      let re: RegExp;
      try {
        re = new RegExp(args.query, "i");
      } catch {
        re = new RegExp(args.query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      }
      const hits: { path: string; line: number; text: string }[] = [];
      let files = index.all();
      if (args.module) files = files.filter((f) => f.module === args.module);
      if (args.glob) {
        const gre = new RegExp("^" + args.glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, ".*").replace(/\*/g, "[^/]*") + "$");
        files = files.filter((f) => gre.test(f.path));
      }
      outer: for (const f of files) {
        let content: string;
        try {
          content = readFileSync(ctx.abs(f.path), "utf8");
        } catch {
          continue;
        }
        const lines = content.split("\n");
        for (let i = 0; i < lines.length; i++) {
          if (re.test(lines[i]!)) {
            const ctxLines = lines.slice(Math.max(0, i - 1), i + 2).join("\n");
            hits.push({ path: f.path, line: i + 1, text: ctxLines });
            if (hits.length >= args.maxHits) break outer;
          }
        }
      }
      return { hits };
    },
  }),

  tool({
    name: "search_find_relevant_code",
    namespace: "search",
    description: "BM25 ranking over identifiers, paths, and stored summaries — the pragmatic 'semantic search'. Give it an intent phrase.",
    inputSchema: { intent: z.string(), k: z.number().int().max(50).default(10) },
    handler: (args, { ctx, index }) => {
      const lex = loadLexicalIndex(ctx);
      const ranked = bm25Search(lex, args.intent, args.k);
      return {
        results: ranked.map((r) => ({
          path: r.docId,
          why: `bm25=${r.score.toFixed(2)}`,
          module: index.get(r.docId)?.module,
          symbols: index.getSymbols(r.docId).slice(0, 8).map((s) => s.name),
        })),
      };
    },
  }),

  tool({
    name: "search_find_examples",
    namespace: "search",
    description: "Like find_relevant_code but restricted to test/example/sample paths — good for 'how is X normally done here'.",
    inputSchema: { concept: z.string(), k: z.number().int().max(30).default(8) },
    handler: (args, { ctx }) => {
      const lex = loadLexicalIndex(ctx);
      const ranked = bm25Search(lex, args.concept, args.k * 4);
      const filtered = ranked.filter((r) => /test|spec|example|sample|__tests__|__fixtures__/i.test(r.docId)).slice(0, args.k);
      return { results: filtered.map((r) => ({ path: r.docId, why: `bm25=${r.score.toFixed(2)}` })) };
    },
  }),
];
