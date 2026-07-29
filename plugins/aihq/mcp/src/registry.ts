import type { z, ZodRawShape } from "zod";
import type { Context } from "./context.js";
import type { FileIndex } from "./store/fileIndex.js";
import type { SummaryCache } from "./store/cache.js";

export interface ServerState {
  ctx: Context;
  index: FileIndex;
  cache: SummaryCache;
}

export interface ToolDef<Shape extends ZodRawShape = ZodRawShape> {
  name: string; // "index_get_file" etc — the `hq_` / namespace prefix is applied by the caller
  namespace: string;
  description: string;
  inputSchema: Shape;
  // `args` is intentionally `any` here (not the per-tool inferred shape): a
  // heterogeneous array of ToolDef<DifferentShapes> collapsed to ToolDef[]
  // for uniform dispatch in index.ts requires the handler's parameter type
  // to be identical across tools. Each tool body still gets full inference
  // because `tool()` below is generic — only the stored interface erases it.
  handler: (args: any, state: ServerState) => unknown | Promise<unknown>;
}

export function tool<Shape extends ZodRawShape>(def: {
  name: string;
  namespace: string;
  description: string;
  inputSchema: Shape;
  handler: (args: z.infer<z.ZodObject<Shape>>, state: ServerState) => unknown | Promise<unknown>;
}): ToolDef<Shape> {
  return def as ToolDef<Shape>;
}
