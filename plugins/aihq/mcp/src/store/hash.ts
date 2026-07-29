import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export function sha256File(absPath: string): string {
  return createHash("sha256").update(readFileSync(absPath)).digest("hex");
}

export function sha256Str(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}
