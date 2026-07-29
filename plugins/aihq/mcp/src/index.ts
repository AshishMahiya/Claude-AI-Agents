import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import path from "node:path";
import { readdirSync, statSync, existsSync } from "node:fs";
import { Context, resolveProjectDir } from "./context.js";
import { FileIndex } from "./store/fileIndex.js";
import { SummaryCache } from "./store/cache.js";
import { envelope, errorEnvelope } from "./shape.js";
import { isGitRepo } from "./util/git.js";
import { indexTools } from "./tools/index_.js";
import { archTools } from "./tools/arch.js";
import { cacheTools } from "./tools/cache_.js";
import { searchTools } from "./tools/search.js";
import { gitTools } from "./tools/git.js";
import { docsTools } from "./tools/docs.js";
import { dbTools } from "./tools/db.js";
import { boardTools } from "./tools/board.js";
import { metricsTools } from "./tools/metrics.js";
import type { ToolDef, ServerState } from "./registry.js";

const projectDir = resolveProjectDir();
const ctx = new Context(projectDir);
const index = new FileIndex(ctx);
const cache = new SummaryCache(ctx);
const state: ServerState = { ctx, index, cache };
if (ctx.adopted) index.loadFromDisk();

const server = new McpServer({ name: "aihq-kb", version: "0.1.0" });

const allTools: ToolDef[] = [
  ...indexTools,
  ...archTools,
  ...cacheTools,
  ...searchTools,
  ...gitTools,
  ...docsTools,
  ...dbTools,
  ...boardTools,
  ...metricsTools,
];

type RegisteredHandle = { enable: () => void; disable: () => void };
const handles = new Map<string, RegisteredHandle>();

function currentEnabledNamespaces(): Set<string> {
  if (!ctx.adopted) return new Set();
  const cfg = ctx.loadConfig();
  const ns = new Set(cfg.namespaces ?? []);
  if (cfg.database?.enabled) ns.add("db");
  return ns;
}

function applyGating(): void {
  const enabled = currentEnabledNamespaces();
  for (const def of allTools) {
    const handle = handles.get(def.name);
    if (!handle) continue;
    if (enabled.has(def.namespace)) handle.enable();
    else handle.disable();
  }
}

for (const def of allTools) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handle = server.registerTool(
    def.name,
    { title: def.name, description: def.description.slice(0, 180), inputSchema: def.inputSchema },
    async (args: Record<string, unknown>) => {
      try {
        if (ctx.adopted) index.loadFromDisk();
        const result = await def.handler(args as never, state);
        const isErr = typeof result === "object" && result !== null && "ok" in result && (result as { ok?: boolean }).ok === false;
        const payload = isErr ? result : envelope(result, { indexRev: index.indexRev, stale: index.staleness().stale });
        return { content: [{ type: "text" as const, text: JSON.stringify(payload) }] };
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        return { content: [{ type: "text" as const, text: JSON.stringify(errorEnvelope(message)) }] };
      }
    }
  );
  handles.set(def.name, handle as unknown as RegisteredHandle);
}
applyGating();

// --- Always-on core tools: available whether or not the project has adopted AIHQ. ---

server.registerTool(
  "hq_status",
  { title: "hq_status", description: "Whether this project has adopted AIHQ, which namespaces are enabled, and index size." },
  async () => {
    const adopted = ctx.adopted;
    const cfg = adopted ? ctx.loadConfig() : null;
    const payload = {
      ok: true,
      data: {
        adopted,
        projectDir,
        namespaces: cfg?.namespaces ?? [],
        databaseEnabled: cfg?.database?.enabled ?? false,
        fileCount: adopted ? index.size() : 0,
        indexRev: adopted ? index.indexRev : 0,
      },
      meta: { tokensApprox: 40, truncated: false, indexRev: adopted ? index.indexRev : 0 },
    };
    return { content: [{ type: "text" as const, text: JSON.stringify(payload) }] };
  }
);

server.registerTool(
  "hq_bootstrap_probe",
  { title: "hq_bootstrap_probe", description: "Cheap first look at a project for bootstrap: file counts by extension, marker files, VCS presence, top-level dirs. Reads no file contents." },
  async () => {
    const extCounts: Record<string, number> = {};
    const markerFiles: string[] = [];
    const markerCandidates = [
      "package.json", "pnpm-workspace.yaml", "tsconfig.json", "requirements.txt", "pyproject.toml",
      "Pipfile", "go.mod", "Cargo.toml", "pom.xml", "build.gradle", "build.gradle.kts", "Gemfile",
      "composer.json", "*.csproj", "*.sln", "Package.swift", "mix.exs", "CMakeLists.txt",
    ];
    let topLevelDirs: string[] = [];
    try {
      const entries = readdirSync(projectDir, { withFileTypes: true });
      topLevelDirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules").map((e) => e.name).slice(0, 40);
      for (const e of entries) {
        if (e.isFile()) {
          if (markerCandidates.includes(e.name)) markerFiles.push(e.name);
          const ext = path.extname(e.name);
          if (ext) extCounts[ext] = (extCounts[ext] ?? 0) + 1;
        }
      }
      // one shallow pass into top dirs for extension counts + csproj/sln globs, still zero content reads
      for (const dirName of topLevelDirs.slice(0, 15)) {
        try {
          const sub = readdirSync(path.join(projectDir, dirName), { withFileTypes: true });
          for (const e of sub) {
            if (e.isFile()) {
              const ext = path.extname(e.name);
              if (ext) extCounts[ext] = (extCounts[ext] ?? 0) + 1;
              if (ext === ".csproj" || ext === ".sln") markerFiles.push(`${dirName}/${e.name}`);
            }
          }
        } catch {
          /* unreadable subdir, skip */
        }
      }
    } catch {
      /* projectDir unreadable — report what we have */
    }
    const fileCount = Object.values(extCounts).reduce((a, b) => a + b, 0);
    const payload = {
      ok: true,
      data: {
        projectDir,
        isGitRepo: isGitRepo(projectDir),
        alreadyAdopted: ctx.adopted,
        topLevelDirs,
        markerFiles: [...new Set(markerFiles)],
        extensionCounts: extCounts,
        isEmpty: fileCount === 0 && topLevelDirs.length === 0,
      },
      meta: { tokensApprox: 200, truncated: false, indexRev: 0 },
    };
    return { content: [{ type: "text" as const, text: JSON.stringify(payload) }] };
  }
);

server.registerTool(
  "hq_reload",
  { title: "hq_reload", description: "Re-read .aihq/config.json and update which tool namespaces are exposed (e.g. after enabling the database namespace)." },
  async () => {
    applyGating();
    const enabled = [...currentEnabledNamespaces()];
    const payload = { ok: true, data: { enabledNamespaces: enabled }, meta: { tokensApprox: 20, truncated: false, indexRev: index.indexRev } };
    return { content: [{ type: "text" as const, text: JSON.stringify(payload) }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
