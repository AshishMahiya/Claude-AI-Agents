# Existing codebase (Phase 1 → 2)

After Phase 1.5/1.6 resolve languages and toolchain:

1. The repo's actual manifest is authoritative for what's already
   installed. `stack-packs.json` only fills genuine gaps (e.g. the repo has
   no test runner declared at all) — and any such gap becomes a proposed
   task on the board (`ownerAgent` = the specialist for that layer), never
   a silent install. You have no Bash; you couldn't install anything even
   if you wanted to.
2. Layer path globs: start from the matched stack pack's `layerGlobs`,
   adjust using the project's actual `topLevelDirs` (e.g. if the repo uses
   `apps/web` and `apps/api` instead of the pack's default `src/`, prefer
   what's actually on disk).
3. Module rules: default to "second path segment", refined per
   `layerGlobs` — e.g. everything under the backend layer's src root gets
   its own module per first-level subdirectory. Don't overthink this; it's
   mechanical and `index_refresh` will actually build the module list from
   these rules, not you.
4. Proceed to Phase 2 (`generation-manifest.md`).
