// Bundles src/index.ts (with @modelcontextprotocol/sdk inlined) into a single
// committed dist/aihq-kb.mjs so a plugin install (git clone, no `npm install`)
// runs immediately on plain Node. Also writes a .sha256 sidecar that CI diffs
// against a fresh rebuild to catch stale committed output.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const outfile = path.join(here, "dist", "aihq-kb.mjs");

await build({
  entryPoints: [path.join(here, "src", "index.ts")],
  bundle: true,
  platform: "node",
  target: "node18",
  format: "esm",
  outfile,
  minify: true,
  legalComments: "none",
  banner: { js: "#!/usr/bin/env node" },
});

const hash = createHash("sha256").update(readFileSync(outfile)).digest("hex");
writeFileSync(outfile + ".sha256", hash + "\n");
console.log(`Built ${path.relative(here, outfile)} (sha256 ${hash.slice(0, 12)}...)`);
