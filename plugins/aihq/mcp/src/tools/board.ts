import { z } from "zod";
import path from "node:path";
import { tool } from "../registry.js";
import { readJson, writeJsonAtomic, appendJsonl, ensureDir } from "../util/io.js";
import { withLock } from "../util/lock.js";
import { validate } from "../util/schema.js";
import type { TaskRecord, ResultRecord, ErrorRecord } from "../types.js";
import taskSchema from "../../../schemas/task.schema.json" with { type: "json" };
import resultSchema from "../../../schemas/result.schema.json" with { type: "json" };
import errorSchema from "../../../schemas/error-report.schema.json" with { type: "json" };
import type { MiniSchema } from "../util/schema.js";
import type { Context } from "../context.js";

interface BoardIndex {
  nextId: number;
  open: string[];
  inProgress: string[];
  blocked: string[];
  done: string[];
  locks: Record<string, string>; // pathGlob -> taskId
}

const EMPTY_INDEX: BoardIndex = { nextId: 1, open: [], inProgress: [], blocked: [], done: [], locks: {} };

function indexFile(ctx: Context): string {
  return path.join(ctx.boardDir, "index.json");
}
function taskFile(ctx: Context, id: string): string {
  return path.join(ctx.boardDir, "tasks", `${id}.json`);
}
function resultFile(ctx: Context, id: string, agent: string): string {
  return path.join(ctx.boardDir, "results", `${id}.${agent}.json`);
}
function errorFile(ctx: Context, id: string, agent: string): string {
  return path.join(ctx.boardDir, "errors", `${id}.${agent}.json`);
}
function logFile(ctx: Context): string {
  return path.join(ctx.boardDir, "log.jsonl");
}
function lockDir(ctx: Context): string {
  return path.join(ctx.boardDir, ".lock");
}

function logTransition(ctx: Context, event: string, extra: Record<string, unknown>): void {
  appendJsonl(logFile(ctx), { ts: new Date().toISOString(), event, ...extra });
}

export const boardTools = [
  tool({
    name: "board_create_task",
    namespace: "board",
    description: "Create a task on the board (Planner only, in practice). Rejects malformed tasks with field-level errors.",
    inputSchema: {
      goal: z.string().min(1),
      businessContext: z.string().default(""),
      ownerAgent: z.string().min(1),
      priority: z.enum(["low", "medium", "high"]).default("medium"),
      requiredFiles: z.array(z.string()).default([]),
      dependencies: z.array(z.string()).default([]),
      acceptanceCriteria: z.array(z.string()).min(1),
      estimatedComplexity: z.enum(["S", "M", "L", "XL"]).default("M"),
      expectedOutput: z.string().default(""),
      validationSteps: z.array(z.string()).default([]),
      locks: z.array(z.string()).default([]),
      createdBy: z.string().default("planner"),
    },
    handler: (args, { ctx }) =>
      withLock(lockDir(ctx), () => {
        const idx = readJson<BoardIndex>(indexFile(ctx), EMPTY_INDEX);
        const taskId = `T-${String(idx.nextId).padStart(4, "0")}`;
        idx.nextId++;
        const task: TaskRecord = {
          taskId,
          goal: args.goal,
          businessContext: args.businessContext,
          ownerAgent: args.ownerAgent,
          priority: args.priority,
          requiredFiles: args.requiredFiles,
          dependencies: args.dependencies,
          acceptanceCriteria: args.acceptanceCriteria,
          estimatedComplexity: args.estimatedComplexity,
          expectedOutput: args.expectedOutput,
          validationSteps: args.validationSteps,
          status: "open",
          createdBy: args.createdBy,
          createdAt: new Date().toISOString(),
          locks: args.locks,
        };
        const errors = validate(taskSchema as MiniSchema, task);
        if (errors.length) return { ok: false, errors };
        writeJsonAtomic(taskFile(ctx, taskId), task);
        idx.open.push(taskId);
        writeJsonAtomic(indexFile(ctx), idx);
        logTransition(ctx, "task_created", { taskId, ownerAgent: args.ownerAgent });
        return { ok: true, taskId };
      }),
  }),

  tool({
    name: "board_get_task",
    namespace: "board",
    description: "Read one task by id.",
    inputSchema: { taskId: z.string() },
    handler: (args, { ctx }) => readJson<TaskRecord | null>(taskFile(ctx, args.taskId), null) ?? { error: "not found" },
  }),

  tool({
    name: "board_list_tasks",
    namespace: "board",
    description: "List tasks, optionally filtered by status and/or owner agent.",
    inputSchema: { status: z.enum(["open", "in_progress", "blocked", "done"]).optional(), owner: z.string().optional() },
    handler: (args, { ctx }) => {
      const idx = readJson<BoardIndex>(indexFile(ctx), EMPTY_INDEX);
      const ids = args.status ? idx[({ open: "open", in_progress: "inProgress", blocked: "blocked", done: "done" } as const)[args.status]] : [...idx.open, ...idx.inProgress, ...idx.blocked, ...idx.done];
      const tasks = ids.map((id) => readJson<TaskRecord | null>(taskFile(ctx, id), null)).filter((t): t is TaskRecord => !!t);
      return { tasks: args.owner ? tasks.filter((t) => t.ownerAgent === args.owner) : tasks };
    },
  }),

  tool({
    name: "board_claim",
    namespace: "board",
    description: "Claim an open task for an agent, taking its path-glob locks. Fails if another task already holds an overlapping lock.",
    inputSchema: { taskId: z.string(), agent: z.string(), agentId: z.string().optional() },
    handler: (args, { ctx }) =>
      withLock(lockDir(ctx), () => {
        const idx = readJson<BoardIndex>(indexFile(ctx), EMPTY_INDEX);
        const task = readJson<TaskRecord | null>(taskFile(ctx, args.taskId), null);
        if (!task) return { ok: false, error: "task not found" };
        for (const glob of task.locks) {
          const holder = idx.locks[glob];
          if (holder && holder !== task.taskId) return { ok: false, error: `path lock held by ${holder}: ${glob}` };
        }
        task.status = "in_progress";
        task.claimedBy = args.agentId ?? args.agent;
        writeJsonAtomic(taskFile(ctx, args.taskId), task);
        idx.open = idx.open.filter((id) => id !== args.taskId);
        if (!idx.inProgress.includes(args.taskId)) idx.inProgress.push(args.taskId);
        for (const glob of task.locks) idx.locks[glob] = task.taskId;
        writeJsonAtomic(indexFile(ctx), idx);
        logTransition(ctx, "task_claimed", { taskId: args.taskId, agent: args.agent });
        return { ok: true, task };
      }),
  }),

  tool({
    name: "board_submit_result",
    namespace: "board",
    description: "Submit a completed task's result. Schema-validated — malformed submissions are rejected with field errors, not silently accepted.",
    inputSchema: {
      taskId: z.string(),
      agent: z.string(),
      status: z.enum(["completed", "failed"]),
      filesChanged: z.array(z.string()).default([]),
      summary: z.string().min(1),
      publicInterfaces: z.array(z.string()).default([]),
      risks: z.array(z.string()).default([]),
      nextSteps: z.array(z.string()).default([]),
      metrics: z.object({ filesRead: z.number().optional(), kbCalls: z.number().optional(), cacheHits: z.number().optional(), durationMs: z.number().optional() }).optional(),
      contractVersion: z.string().default("1.0"),
    },
    handler: (args, { ctx }) =>
      withLock(lockDir(ctx), () => {
        const result: ResultRecord = { ...args };
        const errors = validate(resultSchema as MiniSchema, result);
        if (errors.length) return { ok: false, errors };
        ensureDir(path.join(ctx.boardDir, "results"));
        writeJsonAtomic(resultFile(ctx, args.taskId, args.agent), result);
        logTransition(ctx, "result_submitted", { taskId: args.taskId, agent: args.agent, status: args.status });
        return { ok: true };
      }),
  }),

  tool({
    name: "board_submit_error",
    namespace: "board",
    description: "Submit a failure report instead of a result: reason, files inspected, possible solutions, confidence, what it's blocked on.",
    inputSchema: {
      taskId: z.string(),
      agent: z.string(),
      reason: z.string().min(1),
      filesInspected: z.array(z.string()).default([]),
      possibleSolutions: z.array(z.object({ option: z.string(), impact: z.string().optional(), confidence: z.number() })).default([]),
      confidence: z.number(),
      blockedOn: z.array(z.string()).default([]),
    },
    handler: (args, { ctx }) =>
      withLock(lockDir(ctx), () => {
        const err: ErrorRecord = { ...args };
        const errors = validate(errorSchema as MiniSchema, err);
        if (errors.length) return { ok: false, errors };
        ensureDir(path.join(ctx.boardDir, "errors"));
        writeJsonAtomic(errorFile(ctx, args.taskId, args.agent), err);
        const idx = readJson<BoardIndex>(indexFile(ctx), EMPTY_INDEX);
        idx.inProgress = idx.inProgress.filter((id) => id !== args.taskId);
        if (!idx.blocked.includes(args.taskId)) idx.blocked.push(args.taskId);
        writeJsonAtomic(indexFile(ctx), idx);
        logTransition(ctx, "error_submitted", { taskId: args.taskId, agent: args.agent, reason: args.reason });
        return { ok: true };
      }),
  }),

  tool({
    name: "board_validate",
    namespace: "board",
    description: "Get acceptance criteria + submitted result + validation steps for the Planner to adjudicate. Read-only.",
    inputSchema: { taskId: z.string() },
    handler: (args, { ctx }) => {
      const task = readJson<TaskRecord | null>(taskFile(ctx, args.taskId), null);
      if (!task) return { error: "not found" };
      const result = readJson<ResultRecord | null>(resultFile(ctx, args.taskId, task.ownerAgent), null);
      const errorReport = readJson<ErrorRecord | null>(errorFile(ctx, args.taskId, task.ownerAgent), null);
      return { task, acceptanceCriteria: task.acceptanceCriteria, validationSteps: task.validationSteps, result, errorReport };
    },
  }),

  tool({
    name: "board_close",
    namespace: "board",
    description: "Close a task with a verdict. 'rework' creates a follow-up task carrying the failed criteria and prior result.",
    inputSchema: { taskId: z.string(), verdict: z.enum(["accepted", "rework"]), notes: z.string().default("") },
    handler: (args, { ctx }) =>
      withLock(lockDir(ctx), () => {
        const idx = readJson<BoardIndex>(indexFile(ctx), EMPTY_INDEX);
        const task = readJson<TaskRecord | null>(taskFile(ctx, args.taskId), null);
        if (!task) return { ok: false, error: "not found" };
        idx.inProgress = idx.inProgress.filter((id) => id !== args.taskId);
        idx.blocked = idx.blocked.filter((id) => id !== args.taskId);
        for (const glob of task.locks) if (idx.locks[glob] === args.taskId) delete idx.locks[glob];

        if (args.verdict === "accepted") {
          task.status = "done";
          writeJsonAtomic(taskFile(ctx, args.taskId), task);
          if (!idx.done.includes(args.taskId)) idx.done.push(args.taskId);
          writeJsonAtomic(indexFile(ctx), idx);
          logTransition(ctx, "task_closed", { taskId: args.taskId, verdict: "accepted" });
          return { ok: true };
        }

        // rework: spawn T-000X-R1
        const reworkId = `${args.taskId}-R${(idx.done.filter((d) => d.startsWith(args.taskId + "-R")).length + idx.blocked.filter((d) => d.startsWith(args.taskId + "-R")).length + idx.open.filter((d) => d.startsWith(args.taskId + "-R")).length) + 1}`;
        const rework: TaskRecord = { ...task, taskId: reworkId, status: "open", createdBy: "planner", createdAt: new Date().toISOString(), businessContext: `${task.businessContext}\n\nRework of ${args.taskId}: ${args.notes}` };
        writeJsonAtomic(taskFile(ctx, reworkId), rework);
        task.status = "done"; // original closed, superseded
        writeJsonAtomic(taskFile(ctx, args.taskId), task);
        if (!idx.done.includes(args.taskId)) idx.done.push(args.taskId);
        idx.open.push(reworkId);
        writeJsonAtomic(indexFile(ctx), idx);
        logTransition(ctx, "task_closed", { taskId: args.taskId, verdict: "rework", reworkId });
        return { ok: true, reworkId };
      }),
  }),
];
