import { z } from "zod";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { tool } from "../registry.js";
import { truncateToBudget, clampBudget } from "../shape.js";
import { mergedModules, architectureCascadeKey, moduleCascadeKey } from "../store/modules.js";

export const archTools = [
  tool({
    name: "arch_get_overview",
    namespace: "arch",
    description: "High-level architecture summary: layers, module boundaries, dependency direction, hot spots. Cached prose, not re-derived per call.",
    inputSchema: { budget: z.number().int().optional() },
    handler: (args, { ctx, cache, index }) => {
      const key = architectureCascadeKey(index);
      const cached = cache.get(key);
      if (cached) return { summary: truncateToBudget(cached.summary, clampBudget(args.budget)).text, cacheHit: true, source: "cache" };
      const file = path.join(ctx.knowledgeDir, "architecture.md");
      if (existsSync(file)) {
        const text = readFileSync(file, "utf8");
        return { summary: truncateToBudget(text, clampBudget(args.budget)).text, cacheHit: false, source: "knowledge-file" };
      }
      return { summary: "", note: "no architecture summary yet — run bootstrap or ask the Planner to write one via cache_put_summary(kind:architecture)." };
    },
  }),

  tool({
    name: "arch_get_module_summary",
    namespace: "arch",
    description: "Cached prose summary for one module, or its mechanical record if no prose exists yet.",
    inputSchema: { moduleId: z.string() },
    handler: (args, { cache, index, ctx }) => {
      const key = moduleCascadeKey(index, args.moduleId);
      const cached = cache.get(key);
      if (cached) return { summary: cached.summary, cacheHit: true };
      const mod = mergedModules(ctx).find((m) => m.id === args.moduleId);
      return { summary: mod ? `${mod.id}: ${mod.purpose || "(no prose summary yet)"}` : "unknown module", cacheHit: false };
    },
  }),

  tool({
    name: "arch_get_layer_summary",
    namespace: "arch",
    description: "List modules assigned to a layer (frontend/backend/database/...) per the project's layer globs.",
    inputSchema: { layer: z.string() },
    handler: (args, { ctx, index }) => {
      const cfg = ctx.loadConfig();
      const globs = cfg.layers?.[args.layer] ?? [];
      if (!globs.length) return { layer: args.layer, modules: [], note: "layer not declared in config.layers" };
      const regexes = globs.map((g) => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, ".*").replace(/\*/g, "[^/]*") + "$"));
      const modules = new Set<string>();
      for (const f of index.all()) if (regexes.some((re) => re.test(f.path))) modules.add(f.module);
      return { layer: args.layer, modules: [...modules] };
    },
  }),

  tool({
    name: "arch_get_dependency_graph",
    namespace: "arch",
    description: "Module-level dependency graph (import-derived), capped at 120 edges; collapses further above that.",
    inputSchema: { scope: z.string().optional(), depth: z.number().int().default(2), format: z.enum(["edges", "mermaid"]).default("edges") },
    handler: (args, { ctx }) => {
      const mods = mergedModules(ctx);
      let edges: { from: string; to: string }[] = [];
      for (const m of mods) for (const d of m.deps) edges.push({ from: m.id, to: d });
      if (args.scope) edges = edges.filter((e) => e.from === args.scope || e.to === args.scope);
      if (edges.length > 120) {
        edges = edges.slice(0, 120);
        if (args.format === "mermaid") {
          return { mermaid: toMermaid(edges), truncatedNote: "graph collapsed to first 120 edges" };
        }
      }
      if (args.format === "mermaid") return { mermaid: toMermaid(edges) };
      return { edges };
    },
  }),
];

function toMermaid(edges: { from: string; to: string }[]): string {
  const lines = ["graph LR"];
  for (const e of edges) lines.push(`  ${safeId(e.from)}[${e.from}] --> ${safeId(e.to)}[${e.to}]`);
  return lines.join("\n");
}

function safeId(s: string): string {
  return s.replace(/[^A-Za-z0-9_]/g, "_");
}
