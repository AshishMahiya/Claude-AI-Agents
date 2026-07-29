import { spawnSync } from "node:child_process";

export function runGit(cwd: string, args: string[]): { ok: boolean; out: string } {
  const res = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  if (res.error || res.status !== 0) return { ok: false, out: res.stderr ?? "" };
  return { ok: true, out: res.stdout ?? "" };
}

export function isGitRepo(cwd: string): boolean {
  return runGit(cwd, ["rev-parse", "--is-inside-work-tree"]).ok;
}
