import { z } from "zod";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { tool } from "../registry.js";

interface SchemaFile {
  tables: { name: string; columns: { name: string; type: string; nullable?: boolean; pk?: boolean }[]; indexes?: string[] }[];
  relations: { from: string; to: string; via?: string }[];
  routines: { name: string; kind: string }[];
  generatedFrom?: string;
}

function loadSchema(ctx: { knowledgeDir: string }): SchemaFile | undefined {
  const file = path.join(ctx.knowledgeDir, "schema.json");
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}

const UNAVAILABLE = { available: false, reason: "no .aihq/knowledge/schema.json — parse migrations/DDL during bootstrap or set database.dumpCommand" };

export const dbTools = [
  tool({
    name: "db_get_tables",
    namespace: "db",
    description: "List known tables from the project's parsed schema (migrations/DDL). Empty if no schema was found.",
    inputSchema: {},
    handler: (_args, { ctx }) => {
      const schema = loadSchema(ctx);
      if (!schema) return UNAVAILABLE;
      return { available: true, tables: schema.tables.map((t) => t.name) };
    },
  }),

  tool({
    name: "db_get_entity",
    namespace: "db",
    description: "Get one table's columns, types, and indexes.",
    inputSchema: { table: z.string() },
    handler: (args, { ctx }) => {
      const schema = loadSchema(ctx);
      if (!schema) return UNAVAILABLE;
      const t = schema.tables.find((tt) => tt.name === args.table);
      return t ? { available: true, table: t } : { available: true, found: false };
    },
  }),

  tool({
    name: "db_get_relations",
    namespace: "db",
    description: "Foreign-key style relations, optionally filtered to one table.",
    inputSchema: { table: z.string().optional() },
    handler: (args, { ctx }) => {
      const schema = loadSchema(ctx);
      if (!schema) return UNAVAILABLE;
      const rel = args.table ? schema.relations.filter((r) => r.from === args.table || r.to === args.table) : schema.relations;
      return { available: true, relations: rel };
    },
  }),

  tool({
    name: "db_get_indexes",
    namespace: "db",
    description: "Indexes declared on a table.",
    inputSchema: { table: z.string() },
    handler: (args, { ctx }) => {
      const schema = loadSchema(ctx);
      if (!schema) return UNAVAILABLE;
      const t = schema.tables.find((tt) => tt.name === args.table);
      return { available: true, indexes: t?.indexes ?? [] };
    },
  }),

  tool({
    name: "db_get_routines",
    namespace: "db",
    description: "Stored procedures/functions found in DDL, if any.",
    inputSchema: { name: z.string().optional() },
    handler: (args, { ctx }) => {
      const schema = loadSchema(ctx);
      if (!schema) return UNAVAILABLE;
      const routines = args.name ? schema.routines.filter((r) => r.name === args.name) : schema.routines;
      return { available: true, routines };
    },
  }),
];
