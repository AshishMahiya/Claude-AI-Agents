import symbolRulesData from "../../../data/symbol-rules.json" with { type: "json" };
import type { SymbolRecord } from "../types.js";

interface RuleFile {
  rules: Record<string, { kind: string; pattern: string; flags?: string }[]>;
  genericFallback: { pattern: string; kind: string };
}

const rules = symbolRulesData as RuleFile;
const compiled = new Map<string, { kind: string; re: RegExp }[]>();
for (const [ext, list] of Object.entries(rules.rules)) {
  compiled.set(ext, list.map((r) => ({ kind: r.kind, re: new RegExp(r.pattern, r.flags ?? "") })));
}
const genericRe = new RegExp(rules.genericFallback.pattern);

export function extractSymbols(ext: string, content: string): SymbolRecord[] {
  const lines = content.split("\n");
  const ruleSet = compiled.get(ext);
  const out: SymbolRecord[] = [];

  if (ruleSet && ruleSet.length) {
    lines.forEach((line, i) => {
      for (const { kind, re } of ruleSet) {
        const m = re.exec(line);
        if (m && m[1]) {
          out.push({ name: m[1], kind, line: i + 1, signatureLine: line.trim().slice(0, 160) });
          break;
        }
      }
    });
    return out;
  }

  // Unknown extension: generic fallback tier, capped so a data file or
  // minified blob doesn't produce thousands of junk "symbols".
  lines.forEach((line, i) => {
    if (out.length >= 200) return;
    const m = genericRe.exec(line);
    if (m && m[1] && line.length < 200) {
      out.push({ name: m[1].trim().slice(0, 80), kind: rules.genericFallback.kind, line: i + 1, signatureLine: line.trim().slice(0, 160) });
    }
  });
  return out;
}
