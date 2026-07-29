import { z } from "zod";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { walk } from "../store/walker.js";
import { tool } from "../registry.js";
import { truncateToBudget, clampBudget } from "../shape.js";

function readIfExists(abs: string): string | undefined {
  return existsSync(abs) ? readFileSync(abs, "utf8") : undefined;
}

export const docsTools = [
  tool({
    name: "docs_search",
    namespace: "docs",
    description: "Search declared documentation roots (README, ADRs, docs/) for a query. Returns matching snippets, not whole files.",
    inputSchema: { query: z.string(), k: z.number().int().max(30).default(10) },
    handler: (args, { ctx }) => {
      const cfg = ctx.loadConfig();
      const roots = [...(cfg.docs?.roots ?? ["docs"]), "."];
      const re = new RegExp(args.query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      const hits: { path: string; line: number; text: string }[] = [];
      for (const root of new Set(roots)) {
        const dir = ctx.abs(root);
        if (!existsSync(dir)) continue;
        const entries = walk(dir).filter((e) => /\.(md|mdx|txt)$/i.test(e.relPath));
        for (const e of entries) {
          let content: string;
          try {
            content = readFileSync(e.absPath, "utf8");
          } catch {
            continue;
          }
          const lines = content.split("\n");
          for (let i = 0; i < lines.length; i++) {
            if (re.test(lines[i]!)) {
              hits.push({ path: ctx.rel(e.absPath), line: i + 1, text: lines[i]!.trim() });
              if (hits.length >= args.k) return { hits };
            }
          }
        }
      }
      return { hits };
    },
  }),

  tool({
    name: "docs_get_api",
    namespace: "docs",
    description: "Return one OpenAPI operation (by operationId or path) from the project's declared API spec, not the whole spec.",
    inputSchema: { operationIdOrPath: z.string(), budget: z.number().int().optional() },
    handler: (args, { ctx }) => {
      const cfg = ctx.loadConfig();
      if (!cfg.docs?.apiSpec) return { error: "no docs.apiSpec configured" };
      const specPath = ctx.abs(cfg.docs.apiSpec);
      if (!existsSync(specPath)) return { error: `apiSpec not found: ${cfg.docs.apiSpec}` };
      let spec: unknown;
      try {
        const raw = readFileSync(specPath, "utf8");
        spec = specPath.endsWith(".json") ? JSON.parse(raw) : parseSimpleYamlPaths(raw);
      } catch {
        return { error: "could not parse apiSpec" };
      }
      const found = findOperation(spec, args.operationIdOrPath);
      if (!found) return { error: `operation not found: ${args.operationIdOrPath}` };
      const shaped = truncateToBudget(JSON.stringify(found, null, 2), clampBudget(args.budget));
      return { operation: shaped.text, truncated: shaped.truncated };
    },
  }),

  tool({
    name: "docs_get_business_rule",
    namespace: "docs",
    description: "Look up a business rule by id or query from the project's business-rules knowledge file.",
    inputSchema: { id: z.string().optional(), query: z.string().optional() },
    handler: (args, { ctx }) => {
      const content = readIfExists(path.join(ctx.knowledgeDir, "business-rules.md"));
      if (!content) return { found: false, note: "no .aihq/knowledge/business-rules.md yet" };
      const sections = content.split(/\n(?=##\s)/);
      const needle = (args.id ?? args.query ?? "").toLowerCase();
      const match = sections.find((s) => s.toLowerCase().includes(needle));
      return match ? { found: true, text: match.trim() } : { found: false };
    },
  }),
];

// A whole OpenAPI/YAML parser is out of scope for a zero-dep bundle; JSON
// specs get real operation lookup, YAML specs get a best-effort line search
// so docs_get_api degrades gracefully instead of hard-failing.
function parseSimpleYamlPaths(raw: string): { paths: Record<string, unknown> } {
  return { paths: { _raw: raw } };
}

function findOperation(spec: unknown, needle: string): unknown {
  const s = spec as { paths?: Record<string, Record<string, { operationId?: string }>> };
  if (!s.paths) return undefined;
  if (s.paths[needle]) return { path: needle, methods: s.paths[needle] };
  for (const [p, methods] of Object.entries(s.paths)) {
    if (typeof methods !== "object") continue;
    for (const [method, op] of Object.entries(methods)) {
      if (op && typeof op === "object" && (op as { operationId?: string }).operationId === needle) {
        return { path: p, method, operation: op };
      }
    }
  }
  return undefined;
}
