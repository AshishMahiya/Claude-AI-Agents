import { z } from "zod";
import { tool } from "../registry.js";
import { runGit, isGitRepo } from "../util/git.js";

export const gitTools = [
  tool({
    name: "git_recent_changes",
    namespace: "git",
    description: "Files changed in the last N days, most-changed first. No diffs, no full log — just paths and counts.",
    inputSchema: { days: z.number().int().default(7), limit: z.number().int().max(200).default(30) },
    handler: (args, { ctx }) => {
      if (!isGitRepo(ctx.projectDir)) return { error: "not a git repo" };
      const res = runGit(ctx.projectDir, ["log", `--since=${args.days}.days`, "--name-only", "--pretty=format:"]);
      if (!res.ok) return { error: "git log failed" };
      const counts = new Map<string, number>();
      for (const line of res.out.split("\n")) {
        const p = line.trim();
        if (p) counts.set(p, (counts.get(p) ?? 0) + 1);
      }
      const files = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, args.limit).map(([path, changes]) => ({ path, changes }));
      return { files };
    },
  }),

  tool({
    name: "git_file_history",
    namespace: "git",
    description: "Recent commit subjects touching one file (author + date + subject, no diff).",
    inputSchema: { path: z.string(), limit: z.number().int().max(50).default(10) },
    handler: (args, { ctx }) => {
      if (!isGitRepo(ctx.projectDir)) return { error: "not a git repo" };
      const res = runGit(ctx.projectDir, ["log", `-n${args.limit}`, "--pretty=format:%h|%an|%ad|%s", "--date=short", "--", args.path]);
      if (!res.ok) return { commits: [] };
      const commits = res.out.split("\n").filter(Boolean).map((l) => {
        const [hash, author, date, ...rest] = l.split("|");
        return { hash, author, date, subject: rest.join("|") };
      });
      return { commits };
    },
  }),

  tool({
    name: "git_changed_files",
    namespace: "git",
    description: "Files changed relative to a base ref (default: working tree vs HEAD).",
    inputSchema: { base: z.string().default("HEAD") },
    handler: (args, { ctx }) => {
      if (!isGitRepo(ctx.projectDir)) return { error: "not a git repo" };
      const res = runGit(ctx.projectDir, ["diff", "--name-status", args.base]);
      if (!res.ok) return { error: "git diff failed" };
      const files = res.out.split("\n").filter(Boolean).map((l) => {
        const [status, ...pathParts] = l.split("\t");
        return { status, path: pathParts.join("\t") };
      });
      return { files };
    },
  }),

  tool({
    name: "git_last_touched",
    namespace: "git",
    description: "When and by whom a file was last committed. Substitute for full blame — cheap and usually enough.",
    inputSchema: { path: z.string() },
    handler: (args, { ctx }) => {
      if (!isGitRepo(ctx.projectDir)) return { error: "not a git repo" };
      const res = runGit(ctx.projectDir, ["log", "-1", "--pretty=format:%h|%an|%ad", "--date=iso-strict", "--", args.path]);
      if (!res.ok || !res.out.trim()) return { found: false };
      const [hash, author, date] = res.out.split("|");
      return { found: true, hash, author, date };
    },
  }),

  tool({
    name: "git_owners",
    namespace: "git",
    description: "Top authors of a file by commit count — a cheap proxy for 'who owns this'.",
    inputSchema: { path: z.string(), top: z.number().int().max(10).default(3) },
    handler: (args, { ctx }) => {
      if (!isGitRepo(ctx.projectDir)) return { error: "not a git repo" };
      const res = runGit(ctx.projectDir, ["log", "--pretty=format:%an", "--", args.path]);
      if (!res.ok) return { owners: [] };
      const counts = new Map<string, number>();
      for (const author of res.out.split("\n")) {
        const a = author.trim();
        if (a) counts.set(a, (counts.get(a) ?? 0) + 1);
      }
      const owners = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, args.top).map(([author, commits]) => ({ author, commits }));
      return { owners };
    },
  }),
];
