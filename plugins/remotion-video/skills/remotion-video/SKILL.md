---
name: remotion-video
description: Build, preview, and render programmatic videos with Remotion, the React-based video framework. Use this whenever the user wants an animated video, explainer video, motion graphics, a data-driven video (e.g. rendering the same video many times with different props), a TikTok/YouTube short, or any MP4 they'd rather generate from code than cut in a video editor — even if they never say "Remotion" by name, e.g. "make a video that animates our Q3 numbers in", "turn this list of testimonials into a video where each one fades in", or "I need 50 personalized video variants for these customers". Also trigger on explicit mentions of Remotion, remotion.dev, `npx remotion`, `remotion.config.ts`, or a `<Composition>`/`useCurrentFrame` React component.
---

# Remotion video

Remotion videos are React components rendered frame-by-frame to a video file.
The one rule everything else follows from: **a composition's output must be a
pure function of `useCurrentFrame()`.** No `Date.now()`, no `setTimeout`, no
CSS `transition`/`animation`. Every frame is rendered independently (often in
parallel, sometimes out of order, always in a headless Chrome instance), so
anything that isn't derived from the frame number will look inconsistent or
simply not render. Hold this constraint in mind and most Remotion code
becomes "compute a value from `frame`, apply it as a style or prop."

## 1. Scaffold or locate the project

Check whether the current directory (or the path the user pointed at) already
has a `remotion.config.ts` / a `remotion` dependency in `package.json` — if
so, this is step 2 territory, go edit the existing compositions instead of
scaffolding.

For a fresh project, two options:

- **Bundled starter (default — no network round-trip, known-good).** Copy
  `assets/starter/` (shipped with this skill) into the target directory,
  update the `name` field in its `package.json`, then `npm install`. It's a
  TypeScript + React 19 + Remotion 4 project with Tailwind v4 already wired
  into `remotion.config.ts`, plus a working "HelloWorld" composition you can
  gut and replace.
- **Official CLI**, if the user wants a different template (e.g. TikTok,
  blank, a specific starter) or the bundled one doesn't fit:
  `npx create-video@latest <project-name> --template=<template-name>`.

Either way, end with `npm install` in the project directory before doing
anything else.

## 2. Project anatomy

- `src/index.ts` — entry point, just calls `registerRoot(RemotionRoot)`.
- `src/Root.tsx` — registers every composition via `<Composition id width
  height fps durationInFrames component defaultProps />`. Each `id` is what
  you pass to the render CLI and what shows up in Remotion Studio's sidebar.
  Multiple compositions can live side by side (e.g. mount a small
  sub-component as its own composition to iterate on it in isolation, as the
  starter's `OnlyLogo` composition does).
- Each composition is an ordinary `React.FC<Props>` — no special base class.

## 3. Core primitives

- `useCurrentFrame()` — the only clock. Everything else derives from this.
- `useVideoConfig()` — gives you `{ fps, durationInFrames, width, height }`
  of the *composition* (not necessarily the full render, if you're inside a
  `<Sequence>`).
- `interpolate(frame, [inputRange], [outputRange], options?)` — maps frame
  number (or any derived value) linearly onto an output range. Pass
  `{ extrapolateLeft: "clamp", extrapolateRight: "clamp" }` so values don't
  overshoot outside the defined range — forgetting this is the single most
  common source of "my animation glitches at the start/end."
- `spring({ frame, fps, config })` — physically-eased 0→1 progress, then feed
  the result into `interpolate` for the actual pixel/opacity/scale value.
  Prefer this over hand-rolled easing curves for anything that should feel
  natural (entrances, bounces).
- `<Sequence from={n} durationInFrames={m}>` — shifts everything inside it so
  frame `n` in the parent becomes frame `0` for the children. This is how you
  place scenes on a timeline; children outside their sequence's range aren't
  mounted, so intervals in a video map directly onto `<Sequence>` boundaries.
- `<AbsoluteFill>` — a `position: absolute; inset: 0` div; the default way to
  stack full-bleed layers (background, then content, then overlay).
- `staticFile("name.png")` — resolves a path under `public/` for use in
  `<Img>`, `<Audio>`, etc. Never hardcode `/public/...` — it won't resolve
  correctly during render.
- `<Audio>`, `<Video>`, `<OffthreadVideo>`, `<Img>` — Remotion's own media
  components, frame-synced. Use `<OffthreadVideo>` instead of `<Video>` for
  anything rendered (not just previewed) — it's far more reliable for frame
  seeking during render.

Read `references/patterns.md` for full code for the animations below before
writing something similar from scratch — it covers fade in/out, staggered
list entrances, multi-scene sequencing driven by `<Sequence>`, syncing
animation to audio duration, and data-driven (parametrized) videos.

## 4. Preview

```
npm run dev
```

Opens Remotion Studio — a browser UI with a scrubbable timeline, per-frame
preview, and hot reload on save. This is the fast iteration loop; render only
once the composition looks right in Studio, since a full render is much
slower than scrubbing.

## 5. Render

```
npx remotion render <entry-file> <composition-id> out/video.mp4
```

Useful flags:
- `--props='{"key":"value"}'` — override `defaultProps` for this render.
  This is the mechanism for data-driven video: same composition, different
  props per render, looped over from a script for bulk/personalized output.
- `--codec`, `--image-format`, `--crf` — quality/format controls; defaults
  are sane for MP4/H.264, only reach for these on explicit request.
- Still frame instead of video: `npx remotion still <entry-file>
  <composition-id> out/frame.png [--frame=<n>]`.

## 6. Things that will bite you

- **Determinism.** Never call `Math.random()` directly in a composition —
  every frame (and every render) would get different values. Use
  `random(seed)` from `remotion`, seeded by something frame-derived, when you
  need pseudo-randomness that's still reproducible.
- **Fonts must be explicitly loaded and awaited**, or text renders in a
  fallback font (or not at all) during headless render. Use
  `@remotion/google-fonts/<FontName>`'s `loadFont()`, or `delayRender()` /
  `continueRender()` around a manual `@font-face` load — don't rely on the
  font just being installed on the machine.
- **`durationInFrames` on `<Composition>` must cover the actual content**,
  or the render cuts off mid-animation. When syncing to narration/audio,
  compute duration from the audio file first (`@remotion/media-utils`'
  `getAudioDurationInSeconds` / `parseMedia`) rather than guessing a frame
  count.
- **CSS `transition`/`animation` do nothing in a render** — only style
  values computed from `frame` via `interpolate`/`spring` actually animate,
  since each frame is rendered as an isolated static snapshot.
- Keep components **pure per frame** where possible (avoid heavy
  side-effecting work per render) — Remotion renders frames in parallel
  across workers, so per-frame cost multiplies directly into render time.
