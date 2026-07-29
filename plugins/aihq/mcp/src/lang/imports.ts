import importRulesData from "../../../data/import-rules.json" with { type: "json" };
import type { ImportRecord } from "../types.js";

interface RuleFile {
  rules: Record<string, string[]>;
}

const rules = importRulesData as RuleFile;
const compiled = new Map<string, RegExp[]>();
for (const [ext, patterns] of Object.entries(rules.rules)) {
  compiled.set(ext, patterns.map((p) => new RegExp(p)));
}

export function extractImports(ext: string, content: string): ImportRecord[] {
  const regexes = compiled.get(ext);
  if (!regexes || !regexes.length) return [];
  const out: ImportRecord[] = [];
  const seen = new Set<string>();
  for (const line of content.split("\n")) {
    for (const re of regexes) {
      const m = re.exec(line);
      if (m && m[1] && !seen.has(m[1])) {
        seen.add(m[1]);
        out.push({ target: m[1] });
      }
    }
  }
  return out;
}

// Best-effort resolution of an import target to a project-relative file path
// by suffix match against the known file list. Cheap substitute for a real
// module resolver that would need per-language logic (tsconfig paths,
// Python packages, Go modules, ...).
export function resolveImport(target: string, allRelPaths: string[]): string | undefined {
  const cleaned = target.replace(/^\.\//, "").replace(/\.\.\//g, "");
  const segments = cleaned.split(/[./]/).filter(Boolean);
  if (!segments.length) return undefined;
  const lastSegment = segments[segments.length - 1]!.toLowerCase();
  let best: string | undefined;
  for (const rel of allRelPaths) {
    const base = rel.split("/").pop() ?? "";
    const stem = base.replace(/\.[^.]+$/, "").toLowerCase();
    if (stem === lastSegment || rel.toLowerCase().endsWith("/" + cleaned.toLowerCase())) {
      if (!best || rel.length < best.length) best = rel;
    }
  }
  return best;
}
