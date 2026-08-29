# Remotion animation patterns

Reference code for the patterns named in `SKILL.md`. Copy the shape, adapt
values — these aren't meant to be pasted verbatim into unrelated projects.

## Fade in / hold / fade out

```tsx
const frame = useCurrentFrame();
const { durationInFrames } = useVideoConfig();

const opacity = interpolate(
  frame,
  [0, 20, durationInFrames - 20, durationInFrames],
  [0, 1, 1, 0],
  { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
);

return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
```

Four-point input range (`in-start, in-end, out-start, out-end`) with a
matching four-point output range (`0, 1, 1, 0`) is the standard shape for
"fade in, hold, fade out" — no need for separate interpolate calls.

## Spring entrance (scale/translate)

```tsx
const frame = useCurrentFrame();
const { fps } = useVideoConfig();

const progress = spring({
  frame,
  fps,
  config: { damping: 100 }, // higher damping = less bounce
});

const translateY = interpolate(progress, [0, 1], [50, 0]);
const scale = interpolate(progress, [0, 1], [0.8, 1]);

return (
  <div style={{ transform: `translateY(${translateY}px) scale(${scale})` }}>
    {children}
  </div>
);
```

## Staggered list entrance

Offset each item's spring by its index so items cascade in rather than
popping simultaneously:

```tsx
{items.map((item, i) => {
  const delay = i * 6; // frames between each item's entrance
  const progress = spring({ frame: frame - delay, fps, config: { damping: 100 } });
  const opacity = interpolate(progress, [0, 1], [0, 1]);
  const translateX = interpolate(progress, [0, 1], [-30, 0]);
  return (
    <div key={item.id} style={{ opacity, transform: `translateX(${translateX}px)` }}>
      {item.label}
    </div>
  );
})}
```

## Multi-scene sequencing

Build the timeline as a list of `{ component, durationInFrames }` and derive
`from` by summing prior durations — avoids hand-computed frame offsets going
stale when a scene's length changes:

```tsx
const scenes = [
  { component: <Intro />, durationInFrames: 60 },
  { component: <MainContent />, durationInFrames: 120 },
  { component: <Outro />, durationInFrames: 45 },
];

let cursor = 0;
return (
  <>
    {scenes.map((scene, i) => {
      const from = cursor;
      cursor += scene.durationInFrames;
      return (
        <Sequence key={i} from={from} durationInFrames={scene.durationInFrames}>
          {scene.component}
        </Sequence>
      );
    })}
  </>
);
```

Total composition `durationInFrames` (set on `<Composition>` in `Root.tsx`)
must equal `cursor` after the loop — compute it the same way when defining
the composition so the two never drift apart.

## Syncing to audio / narration length

```tsx
import { getAudioDurationInSeconds } from "@remotion/media-utils";

const durationInSeconds = await getAudioDurationInSeconds(staticFile("narration.mp3"));
const durationInFrames = Math.ceil(durationInSeconds * fps);
```

Use this at composition-registration time (e.g. via `calculateMetadata` on
`<Composition>`) rather than hardcoding a guessed frame count — a video that
cuts off before the narration finishes is the most common "the audio doesn't
match" bug report.

## Data-driven / parametrized video

Define props with a schema so both Studio and the render CLI validate input:

```tsx
import { z } from "zod";
import { zColor } from "@remotion/zod-types";

export const captionSchema = z.object({
  name: z.string(),
  quote: z.string(),
  accentColor: zColor(),
});

export const Caption: React.FC<z.infer<typeof captionSchema>> = ({ name, quote, accentColor }) => {
  // ...
};
```

Register with `schema={captionSchema}` on `<Composition>`, then render many
variants by looping `--props` externally:

```bash
for row in "${rows[@]}"; do
  npx remotion render src/index.ts Caption "out/${row_id}.mp4" --props="${row_json}"
done
```

For large batches, prefer the Node.js `renderMedia` API
(`@remotion/renderer`) over shelling out per row — it reuses the bundled
composition across renders instead of re-bundling every time.
