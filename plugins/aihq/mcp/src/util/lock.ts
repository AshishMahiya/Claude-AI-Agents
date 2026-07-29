import { existsSync, mkdirSync, rmdirSync, statSync } from "node:fs";
import path from "node:path";

// Advisory lock via mkdir (atomic on every platform we care about) so
// board writes from concurrent tool calls don't interleave. Stale locks
// (holder crashed) expire after staleMs so the board never wedges shut.
export function withLock<T>(lockDir: string, fn: () => T, staleMs = 5000, retries = 50): T {
  mkdirSync(path.dirname(lockDir), { recursive: true });
  for (let i = 0; i < retries; i++) {
    try {
      mkdirSync(lockDir);
      try {
        return fn();
      } finally {
        try {
          rmdirSync(lockDir);
        } catch {
          /* already gone */
        }
      }
    } catch {
      if (existsSync(lockDir)) {
        try {
          const age = Date.now() - statSync(lockDir).mtimeMs;
          if (age > staleMs) {
            try {
              rmdirSync(lockDir);
            } catch {
              /* race, retry */
            }
            continue;
          }
        } catch {
          /* lock vanished between checks, retry */
        }
      }
      busyWaitMs(10);
    }
  }
  throw new Error(`AIHQ: could not acquire lock ${lockDir} after ${retries} attempts`);
}

function busyWaitMs(ms: number): void {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    /* MCP server tools are synchronous per-call; a short spin is simpler
       and safer here than threading async lock-wait through every caller. */
  }
}
