# Detection (Phase 1)

Goal: fill in as many facts as possible cheaply, so Phase 1.5's mandatory
question can pre-select sensible defaults. Detection never decides anything
on its own — it only proposes.

## Steps

1. Take the `markerFiles` and `extensionCounts` from the `hq_bootstrap_probe`
   result (already called in Phase 0 — don't call it again).
2. Walk `data/stack-signatures.json`. For each signature, check whether its
   `markers` are present in `markerFiles`/`topLevelDirs`. A marker of the
   form `file:token` means "the file exists and its content plausibly
   contains that token" — that requires actually reading the file, which you
   cannot do (no Read tool). Instead, delegate this specific check: ask a
   specialist to read at most 3 candidate manifest files (`package.json`,
   `*.csproj`, `pyproject.toml`, whichever the probe found) and report back
   which dependency-name tokens they contain, as a tiny JSON list. This is
   the one place bootstrap spawns a subagent before the roster exists —
   treat it as a throwaway detection helper, not a roster member.
3. For each matched signature, record its `facts` with
   `source:"signature"`, `confidence` from the signature.
4. For anything the signature table didn't cover (e.g. layer paths,
   whether tests live in `tests/` or `__tests__/`), reason from
   `topLevelDirs` alone — record with `source:"inferred"` and a confidence
   you actually believe, not a default. Don't guess past what you can
   support from the directory listing.
5. Do not act on any of this yet. Everything flows into Phase 1.5's
   question as pre-filled defaults, full stop.

## What NOT to do

- Don't read whole files "just to be sure" — that's what the one delegated
  manifest-read step in step 2 is for, and it's capped at 3 files.
- Don't silently accept a signature match below 0.6 confidence as fact.
- Don't skip Phase 1.5 because detection was confident. It's mandatory
  regardless — see the SKILL.md rationale.
