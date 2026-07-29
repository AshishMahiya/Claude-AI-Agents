// Shared shapes used across the store, tools, and index. Kept in one file
// because the server is a single small bundle, not a library with consumers.

export interface FileRecord {
  path: string; // posix-relative to project root
  size: number;
  mtimeMs: number;
  sha256: string;
  lang: string; // extension-derived language id, "" if unknown
  module: string; // module id this file was assigned to
  symbolsSha: string; // sha256 of the extracted symbol list (for cache cascade)
  importsSha: string; // sha256 of the extracted import list
  loc: number;
}

export interface SymbolRecord {
  name: string;
  kind: string;
  line: number;
  signatureLine: string;
}

export interface ImportRecord {
  target: string; // raw import string as written
  resolvedPath?: string; // best-effort resolution to a project file
}

export interface ModuleRecord {
  id: string;
  purpose: string;
  owner: string;
  deps: string[];
  files: string[];
  publicApis: string[];
  tables: string[];
  tests: string[];
  source: "mechanical" | "planner" | "user";
}

export interface CachedSummary {
  key: string;
  kind: "file" | "module" | "architecture";
  summary: string;
  model?: string;
  createdAt: string;
}

export interface ToolResultMeta {
  tokensApprox: number;
  truncated: boolean;
  cursor?: string;
  cacheHit?: boolean;
  indexRev: number;
  stale?: boolean;
}

export interface ToolEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: string;
  meta: ToolResultMeta;
}

export interface AihqConfig {
  version: number;
  frameworkVersion: string;
  namespaces: string[];
  database: { enabled: boolean; dumpCommand?: string };
  commands: { build?: string; test?: string; lint?: string; install?: string };
  layers: Record<string, string[]>; // layer name -> glob[]
  ignore: string[];
  moduleRules: { pattern: string; moduleFromSegment: number }[];
  docs: { roots: string[]; apiSpec?: string };
  board: { commit: boolean };
  stackPack?: unknown;
  generated?: Record<string, unknown>;
  overrides?: Record<string, unknown>;
  _meta?: { generatedAt: string; pluginVersion: string; generatedHash?: string };
}

export interface ScopeRole {
  read: string[];
  write: string[];
  deny: string[];
  bashPolicy: "allowlist" | "open" | "deny";
  bashAllowlist: string[];
}

export interface ScopesFile {
  version: number;
  roles: Record<string, ScopeRole>;
}

export interface TaskRecord {
  taskId: string;
  goal: string;
  businessContext: string;
  ownerAgent: string;
  priority: "low" | "medium" | "high";
  requiredFiles: string[];
  dependencies: string[];
  acceptanceCriteria: string[];
  estimatedComplexity: "S" | "M" | "L" | "XL";
  expectedOutput: string;
  validationSteps: string[];
  status: "open" | "in_progress" | "blocked" | "done";
  createdBy: string;
  createdAt: string;
  locks: string[];
  claimedBy?: string;
}

export interface ResultRecord {
  taskId: string;
  agent: string;
  status: "completed" | "failed";
  filesChanged: string[];
  summary: string;
  publicInterfaces: string[];
  risks: string[];
  nextSteps: string[];
  metrics?: { filesRead?: number; kbCalls?: number; cacheHits?: number; durationMs?: number };
  contractVersion: string;
}

export interface ErrorRecord {
  taskId: string;
  agent: string;
  reason: string;
  filesInspected: string[];
  possibleSolutions: { option: string; impact?: string; confidence: number }[];
  confidence: number;
  blockedOn: string[];
}
