import { z } from "zod";
import path from "node:path";
import { tool } from "../registry.js";
import { appendJsonl, readJsonl } from "../util/io.js";
import type { Context } from "../context.js";

interface MetricEvent {
  ts: string;
  event: string;
  agentId?: string;
  agentType?: string;
  taskId?: string;
  tool?: string;
  ok?: boolean;
  bytesOut?: number;
  path?: string;
}

function runsFile(ctx: Context): string {
  return path.join(ctx.aihqDir, "metrics", "runs.jsonl");
}

export const metricsTools = [
  tool({
    name: "metrics_record",
    namespace: "metrics",
    description: "Append a metric event (also written automatically by the PostToolUse hook for every tool call).",
    inputSchema: {
      event: z.string(),
      agentId: z.string().optional(),
      agentType: z.string().optional(),
      taskId: z.string().optional(),
      tool: z.string().optional(),
      ok: z.boolean().optional(),
    },
    handler: (args, { ctx }) => {
      const record: MetricEvent = { ts: new Date().toISOString(), ...args };
      appendJsonl(runsFile(ctx), record);
      return { ok: true };
    },
  }),

  tool({
    name: "metrics_report",
    namespace: "metrics",
    description: "Aggregate metrics since a timestamp: files read (approx), tool mix, cache hit ratio, task success rate. Token figures are labeled approx — see /cost for real numbers.",
    inputSchema: { since: z.string().optional() },
    handler: (args, { ctx, cache }) => {
      const events = readJsonl<MetricEvent>(runsFile(ctx));
      const since = args.since ? new Date(args.since).getTime() : 0;
      const filtered = events.filter((e) => new Date(e.ts).getTime() >= since);

      const toolCounts: Record<string, number> = {};
      const byAgent: Record<string, number> = {};
      let filesRead = 0;
      let approxBytes = 0;

      for (const e of filtered) {
        if (e.tool) toolCounts[e.tool] = (toolCounts[e.tool] ?? 0) + 1;
        if (e.agentType) byAgent[e.agentType] = (byAgent[e.agentType] ?? 0) + 1;
        if (e.tool === "Read" || e.event === "file_read") filesRead++;
        if (e.bytesOut) approxBytes += e.bytesOut;
      }

      return {
        eventCount: filtered.length,
        filesRead,
        toolCounts,
        byAgent,
        cacheStats: cache.stats(),
        tokensApproxNote: "bytesOut/4 heuristic — use /cost or OTel export for real token figures",
        tokensApprox: Math.round(approxBytes / 4),
      };
    },
  }),
];
