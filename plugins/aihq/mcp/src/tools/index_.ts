import { z } from "zod";
import { readFileSync } from "node:fs";
import { tool } from "../registry.js";
import { clampBudget, truncateToBudget, paginate } from "../shape.js";
import { mergedModules, buildModules, saveGeneratedModules } from "../store/modules.js";
import { buildLexicalIndex } from "../store/lexical.js";

export const indexTools = [
  tool({
    name: "index_get_file",
    namespace: "index",
    description: "Get a file: outline (symbols+imports+LOC), a line range, or full content if under 400 lines.",
    inputSchema: {
      path: z.string(),
      mode: z.enum(["outline", "range", "full"]).default("outline"),
      startLine: z.number().int().optional(),
      endLine: z.number().int().optional(),
      budget: z.number().int().optional(),
    },
    handler: (args, { ctx, index }) => {
      const rec = index.get(args.path);
      if (!rec) return { error: `not indexed: ${args.path}` };
      const budget = clampBudget(args.budget);

      if (args.mode === "outline") {
        const symbols = index.getSymbols(args.path).slice(0, 60);
        const imports = index.getImports(args.path).slice(0, 40).map((i) => i.target);
        return { path: rec.path, module: rec.module, lang: rec.lang, loc: rec.loc, sha256: rec.sha256, symbols, imports };
      }

      const content = readFileSync(ctx.abs(args.path), "utf8");
      const lines = content.split("\n");
      if (args.mode === "range") {
        const start = Math.max(1, args.startLine ?? 1);
        const end = Math.min(lines.length, args.endLine ?? start + 50);
        const slice = lines.slice(start - 1, end).join("\n");
        const shaped = truncateToBudget(slice, budget);
        return { path: rec.path, startLine: start, endLine: end, content: shaped.text, truncated: shaped.truncated };
      }
      // full
      if (rec.loc > 400) {
        return { error: `file has ${rec.loc} lines; use mode:"range" or mode:"outline" instead of full` };
      }
      const shaped = truncateToBudget(content, budget);
      return { path: rec.path, content: shaped.text, truncated: shaped.truncated };
    },
  }),

  tool({
    name: "index_search_files",
    namespace: "index",
    description: "Search indexed files by path substring/glob, optionally filtered by module. Returns metadata, not contents.",
    inputSchema: { pattern: z.string(), module: z.string().optional(), limit: z.number().int().max(200).default(50), cursor: z.string().optional() },
    handler: (args, { index }) => {
      const re = new RegExp(args.pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*"), "i");
      let matches = index.all().filter((f) => re.test(f.path) || f.path.includes(args.pattern));
      if (args.module) matches = matches.filter((f) => f.module === args.module);
      const { page, nextCursor } = paginate(matches, args.cursor, args.limit);
      return { files: page.map((f) => ({ path: f.path, module: f.module, lang: f.lang, loc: f.loc, sha256: f.sha256 })), nextCursor, total: matches.length };
    },
  }),

  tool({
    name: "index_find_symbol",
    namespace: "index",
    description: "Find a symbol (function/class/etc) by name across the index. Returns location, not the body.",
    inputSchema: { name: z.string(), kind: z.string().optional(), exact: z.boolean().default(false), limit: z.number().int().max(100).default(30) },
    handler: (args, { index }) => {
      const results: { name: string; kind: string; path: string; line: number; signatureLine: string; module: string }[] = [];
      for (const f of index.all()) {
        for (const s of index.getSymbols(f.path)) {
          const matches = args.exact ? s.name === args.name : s.name.toLowerCase().includes(args.name.toLowerCase());
          if (matches && (!args.kind || s.kind === args.kind)) {
            results.push({ name: s.name, kind: s.kind, path: f.path, line: s.line, signatureLine: s.signatureLine, module: f.module });
          }
        }
        if (results.length >= args.limit) break;
      }
      return { results: results.slice(0, args.limit) };
    },
  }),

  tool({
    name: "index_get_module",
    namespace: "index",
    description: "Get a module's record: purpose, owner, deps, files, public APIs, DB tables, tests. The Project Index unit from the source plan.",
    inputSchema: { moduleId: z.string() },
    handler: (args, { ctx }) => {
      const mods = mergedModules(ctx);
      const m = mods.find((mm) => mm.id === args.moduleId);
      if (!m) return { error: `unknown module: ${args.moduleId}`, available: mods.map((mm) => mm.id).slice(0, 30) };
      return m;
    },
  }),

  tool({
    name: "index_stats",
    namespace: "index",
    description: "Index counts and staleness — call before trusting search results after external edits.",
    inputSchema: {},
    handler: (_args, { index }) => {
      const st = index.staleness();
      return { fileCount: index.size(), indexRev: index.indexRev, staleness: st };
    },
  }),

  tool({
    name: "index_refresh",
    namespace: "index",
    description: "Incrementally rescan the project (or given path prefixes) and update the index, modules, and search. Cheap: only changed files are re-hashed/re-extracted.",
    inputSchema: { paths: z.array(z.string()).optional() },
    handler: (args, { ctx, index }) => {
      const cfg = ctx.loadConfig();
      const result = index.refresh(cfg, args.paths);
      if (result.changed > 0 || args.paths === undefined) {
        const mods = buildModules(ctx, index);
        saveGeneratedModules(ctx, mods);
        buildLexicalIndex(ctx, index);
      }
      return result;
    },
  }),
];
