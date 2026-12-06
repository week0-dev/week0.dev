# Plan: wire-lesson replay — capturing circuit edits + student-side playback

## Context

`/dev/record` currently has three modes: Code, Reading, and (as of today)
Wire. Wire-mode capture records audio + article highlights the same way
Reading does; the `HardwareCanvas` is mounted alongside the article so
the author narrates with the circuit on screen, but **circuit edits
themselves aren't captured**. The canvas just shows the seeded starter
state; whatever the author places/drags during the take is invisible to
the student.

This spec extends the existing event-replay pipeline (see
[event-replay-plan.md](./event-replay-plan.md)) to cover wire edits.
After it ships, a wire-lesson recording plays back with the circuit
building itself as the author talks — the same way code lessons already
play back with the editor typing itself.

Companion feature to the existing replay engine. Must not break
code/reading replays; must share the same clock, bundle, and student
playback shell.

## Design constraints (inherited)

From [event-replay-plan.md](./event-replay-plan.md):

- **One clock.** The dispatcher's audio-driven `setClock` already gives
  every event (code, highlight, auto-pause) a shared timeline. Wire
  events must stamp against the same clock — no second timebase.
- **Bounded memory.** Don't snapshot per event. Use the same
  `buildSnapshots({ everyN })` cadence pattern that
  `packages/events/src/snapshots.ts` uses for code replays.
- **Codec forward-compat.** `decodeEvents` uses `KNOWN_EVENT_TYPES` as
  an allowlist — unknown types throw. Adding wire types means bumping
  that allowlist (and `EVENT_SCHEMA_VERSION` if we want to detect
  old-player-vs-new-bundle at load time).
- **No `@learnrobotics/hardware` dep in `@learnrobotics/events`.** The
  events package is the editor's abstract timeline; it can't take a
  dependency on the hardware package. Wire events carry their payload
  as plain JSON (strings, numbers, nested records). The sink lives in
  the hardware/editor layer and knows how to reconstitute a `Circuit`.

## Approach

### 1. Event types — snapshot-only, deterministic apply

**Explicit rejection of delta ops.** The user's directive: *"we don't
want to rerun wire stuff or auto place stuff, so it should be more
stateless snapshots instead of every interaction."* Replay must NOT
invoke libavoid routing, auto-arrange, auto-wire, or placement helpers
on the student side. Every tick, the student's canvas is fed the
author's circuit verbatim — no computation, no re-derivation. Snapshots
are the only shape that guarantees this. (This also kills a whole
class of "the preview looks subtly different than the recording" bugs
from version drift in routing heuristics.)

Size implications of snapshot-only: a full wire lesson's Circuit JSON
is 2-8 KB uncompressed (10-30 elements, 20-40 cables). ~300 mutations
over a 10-minute take = 1.5 MB raw, ~150-300 KB gzipped. Smaller than
typical lesson audio. Not a concern for v1.

**Schema additions in `packages/events/src/schema.ts`:**

```ts
export type WireSetCircuitEvent = {
  t: number;
  type: "wire:set-circuit";
  /** Serialized circuit — the same string shape `hardware.json` stores
   *  in the vfs, produced by `toJSON(circuit)` in `@learnrobotics/hardware`.
   *  Kept as a string (not a parsed object) so the events package has no
   *  dependency on hardware types; the wire sink parses on apply. */
  circuit: string;
};

export type WireSetViewEvent = {
  t: number;
  type: "wire:set-view";
  /** The author's camera at this moment, in world coordinates. Shape
   *  matches `Camera` from `@learnrobotics/hardware` — `{ x, y, w, h }`
   *  as an SVG viewBox rect. "Space-aware" by construction: the student
   *  canvas renders this as a viewBox and SVG's `preserveAspectRatio`
   *  letterboxes it into whatever viewport the student has, so the
   *  author's region is always fully visible regardless of form factor.
   *  No raw pan/zoom numbers — those would drift with viewport size. */
  view: { x: number; y: number; w: number; h: number };
};
```

Two event types. Separated because:
- Camera updates much more frequently than circuit mutations (pan while
  narrating, zoom into a pin, pan to the next section). Bundling camera
  into the circuit snapshot would either miss pans-without-edits or
  balloon the bundle by re-emitting the full circuit on every mouse
  move.
- They apply independently on replay: a seek between two circuit
  snapshots still wants the right camera for that moment.

Add both to `KNOWN_EVENT_TYPES`. Extend `ReplayEvent` union.

**Why `wire:` prefix:** mirrors `highlight` / `highlight-clear` /
`auto-pause` which are overlay events with their own namespace feel.
Code edits (`edit`, `cursor`, `selection`, etc.) stay unprefixed because
they're the primary surface. Wire is a sibling surface.

**Why `w, h` (not `width, height`):** matches the existing `Camera`
type in `packages/hardware/src/caricatures/CircuitPreview.tsx:91`.
Serialized bytes are a minor win; the real reason is so the sink can
pass the event payload straight to `setCamera` without a key-remap step.

### 2. Capture plumbing

**Circuit mutations.** `HardwareCanvas` already has an
`onChange?: (next: Circuit) => void` that fires on every user-initiated
edit *and specifically does not fire from the auto-routing loop* (see
the comment at `packages/hardware/src/editor/HardwareCanvas.tsx:82-87`).
That's the exact boundary we need — the raw routing output never leaves
the canvas, so snapshots can't accidentally include stale pathfind data.

**Camera.** Not yet exposed to the parent. `HardwareCanvas` owns a
local `camera` signal (`HardwareCanvas.tsx:177`). Add a new prop:

```ts
// packages/hardware/src/editor/HardwareCanvas.tsx
export interface HardwareCanvasProps {
  …
  /** Fires on every user-initiated camera change (pan, zoom, snap-to-fit
   *  button press). Does NOT fire on the initial computeContentBounds
   *  seed — that would synthesize a view event with t=0 on mount, which
   *  the dispatcher's init path already handles. */
  onCameraChange?: (next: Camera) => void;
}
```

Wire it into the existing `setCamera` call sites. Only user-initiated
ones: pan gesture end, zoom wheel step, snap-to-fit button, double-click
reset. NOT the viewport-resize path (not user-initiated and would spam
events whenever the student resizes the window during a take).

**Record-page plumbing.** In `web/src/routes/dev/record.tsx`'s
`CaptureWireStage`:

```ts
<Wire
  articleSlot={…}
  onCircuitChange={(circuitJson) => {
    if (!recording()) return;
    dispatcher.emit({ t: now(), type: "wire:set-circuit", circuit: circuitJson });
  }}
  onCameraChange={(view) => {
    if (!recording()) return;
    dispatcher.emit({ t: now(), type: "wire:set-view", view });
  }}
  …
/>
```

**`Wire` variant forwards both callbacks.** Add matching props in
`packages/editor/src/Variants/Wire/Wire.tsx`:

```ts
export type WireProps = {
  …
  /** Fires AFTER the vfs write, with the serialized circuit string.
   *  Admin recorder uses this to emit `wire:set-circuit` events into a
   *  dispatcher. Not called during replay (the engine drives the store
   *  from outside). */
  onCircuitChange?: (circuitJson: string) => void;
  /** Fires on every user-initiated pan/zoom. Passed straight through
   *  from `HardwareCanvas.onCameraChange`. */
  onCameraChange?: (view: Camera) => void;
};

const onCircuitChange = (next: Circuit) => {
  const json = toJSON(next);
  store.vfs.write(HARDWARE_FILE, json);
  props.onCircuitChange?.(json);
};
```

**Capture-time coalescing.** Camera events can fire at ~60 Hz during a
smooth pan. That's wasteful. Debounce at the `CaptureWireStage` layer:
coalesce `onCameraChange` into trailing-edge emits with a 150-250 ms
window. The author's eye can't distinguish sub-200 ms camera moves on
playback. Keeps event counts reasonable without changing the schema.

### 3. Playback plumbing — `WireSink` + engine wiring

`packages/events/src/snapshots.ts` currently defines a `FileSink` interface
for code replay. Wire needs its own tiny sink interface since it doesn't
share the file-based shape:

```ts
export interface WireSink {
  /** Replace the canvas's circuit. Parsing happens inside the sink
   *  (which lives in the editor/hardware layer, not here). */
  setCircuit(circuitJson: string): void;
  /** Move the canvas camera to this world-space viewBox. */
  setView(view: { x: number; y: number; w: number; h: number }): void;
}
```

The `ReplayEngine` (currently FileSink-only) gains an optional
`wireSink` option:

```ts
export type ReplayEngineOptions = {
  events: readonly ReplayEvent[];
  sink: FileSink;              // code sink (existing)
  wireSink?: WireSink;         // new, optional
  clock: Clock;
  …
};
```

Dispatch in the engine's event-apply loop:

```ts
case "wire:set-circuit":
  this.wireSink?.setCircuit(event.circuit);
  break;
case "wire:set-view":
  this.wireSink?.setView(event.view);
  break;
```

**Seek is state-lookup, not state-rebuild.** Snapshot-only means seek
for wire never walks a tape. On every clock tick (and every scrub)
the engine:

1. Binary-searches `circuitEvents` for the last `wire:set-circuit` with
   `t <= clock.now()`. Calls `sink.setCircuit(latest.circuit)`.
2. Binary-searches `viewEvents` for the last `wire:set-view` with
   `t <= clock.now()`. Calls `sink.setView(latest.view)`.

Pre-indexed at engine construction time:

```ts
const circuitEvents = events.filter((e) => e.type === "wire:set-circuit");
const viewEvents    = events.filter((e) => e.type === "wire:set-view");
```

Both arrays are already sorted by `t` (the dispatcher emits in order).
Binary-search is `O(log n)` per seek regardless of lesson length. No
replay of auto-routing, no incremental apply — the student's canvas
is a pure projection of (clock, event array).

**Composite seek:** On a seek to time t, the engine replays BOTH the
file-sink tape (via the existing snapshots-plus-apply machinery for
code events) AND the wire-sink tape (via two binary searches, above).
They share the clock; they don't share state. One scrub, both surfaces
refresh. For wire-only recordings, the code path is a no-op (empty
event filter).

**No "pre-recording" view event needed.** If the first `wire:set-view`
in the stream is at t=5000ms, scrubs to t<5000ms get the initial camera
from the init pathway: the `init` event is extended to optionally carry
an initial `view`, OR the wire sink falls back to
`computeContentBounds(initialCircuit)` if no view event ≤ t exists. Pick
one at implementation time; both work.

### 4. Student-side mount — `Wire` with `recording`

`CodeRunner` already accepts a `recording={ events, audioUrl }` prop
and mounts the `ReplayEngine` with its vfs as the sink. Wire needs the
symmetric treatment:

```ts
// packages/editor/src/Variants/Wire/Wire.tsx
export type WireProps = {
  …
  /** When set, the canvas is readonly, the circuit is driven by the
   *  engine replaying `wire:set-circuit` snapshots, and the camera is
   *  driven by `wire:set-view` events. The canvas's own pan/zoom
   *  handlers no-op in this mode so the student can't desync the
   *  view from the author's. */
  recording?: { events: readonly ReplayEvent[]; audioUrl: string };
};
```

Internally: when `recording` is present,
- freeze the canvas edits (`HardwareCanvas` gains a `readonly` prop, OR
  the Wire variant stops threading `onChange` and we add a shallow
  overlay div that blocks pointer events — simpler, no API churn),
- **also** freeze the camera: `HardwareCanvas` either accepts a
  controlled `camera` prop (preferred) or exposes a `setCamera` imperative
  handle. The replay sink's `setView` calls into it. The current
  `camera` signal lives inside the canvas; we need to make it writable
  from outside without breaking the uncontrolled default,
- mount the engine with
  `wireSink = {
    setCircuit: (json) => setCircuitState(fromJSON(json)),
    setView: (v) => setCameraState(v),
  }`,
- render the `ReplayTimeline` controls + audio alongside (existing
  pattern, shared with CodeRunner/ReadingLesson).

The lesson route (`WireLessonView` in `$lessonSlug.tsx`) passes
`recording` when the lesson's `meta.<locale>.ts` declares a `recording:`
id. Same wiring pattern as code lessons today.

**Space-awareness is free.** `HardwareCanvas` renders the circuit as
SVG with `viewBox="{x} {y} {w} {h}"`. SVG's default
`preserveAspectRatio="xMidYMid meet"` letterboxes that box into
whatever container size the student has — so a wide author viewport
plays back fine on a narrow phone and vice versa. No math in our
code. Confirm the default is active (no `preserveAspectRatio="none"`
override) at implementation time.

### 5. Admin-record page — complete the loop

`web/src/routes/dev/record.tsx`:

- `CaptureWireStage`: add the `onCircuitChange={emitWireEvent}` hook as
  described in step 2.
- `EditStage`: when `session.kind === "wire"`, mount `Wire` with
  `recording={{ events, audioUrl }}` in the preview pane, replacing the
  current `ReadingLesson`-only preview. Author now previews the real
  playback (voice + circuit + highlights) end-to-end.
- Publish metadata: no change needed — the `kind: "wire"` metadata
  branch added today is enough.
- The `/dev/record` capture UI gains no new buttons; wire events are
  captured implicitly by canvas interaction, just like code edits are
  captured by keystrokes.

### 6. Bundle + codec

- `EVENT_SCHEMA_VERSION` → 2. Bump in `packages/events/src/schema.ts`.
- `KNOWN_EVENT_TYPES` → add `"wire:set-circuit"` and `"wire:set-view"`.
- `decodeEvents` already type-safe; no logic change needed once the
  allowlist includes the new type.
- `encodeEvents` is JSON-per-line and version-agnostic; no change.
- `hashBundle` is already content-addressed and pulls everything from
  canonical JSON; no change.
- Existing bundles (version 1) are forward-compatible: they don't
  contain `wire:set-circuit` events, so a v2-aware decoder handles them
  without special-casing. A v1-only decoder loading a v2 bundle would
  throw on the unknown type — tolerable for admin tooling.

## Files touched (concrete list)

Core:
- `packages/events/src/schema.ts` — new `WireSetCircuitEvent`, bump
  `EVENT_SCHEMA_VERSION`, extend union + `KNOWN_EVENT_TYPES`.
- `packages/events/src/snapshots.ts` — add `WireSink` interface, teach
  `applyEventToSink` (or a parallel dispatch) to handle the new type.
- `packages/events/src/engine.ts` — wire the `wireSink` option into
  `ReplayEngineOptions` and the apply loop.

Editor:
- `packages/editor/src/Variants/Wire/Wire.tsx` — add `onCircuitChange`
  (capture) and `recording` (playback) props. Mount the engine +
  freeze the canvas when `recording` is set.
- `packages/hardware/src/editor/HardwareCanvas.tsx` — either (a) add a
  `readonly?: boolean` prop or (b) rely on a pointer-blocking overlay.
  Pick (a) if it's one line in the pointerdown handler; otherwise (b)
  for scope.

Admin tool:
- `web/src/routes/dev/record.tsx` — `CaptureWireStage` emits via
  `onCircuitChange`; `EditStage` preview uses `Wire` with `recording`
  for wire sessions.

Student route:
- `web/src/routes/units/$unitSlug/$chapterSlug/$lessonSlug.tsx` — the
  `WireLessonView` already threads `recording` through the lesson meta.
  Confirm the shape matches once `Wire` accepts it; no new plumbing
  expected.

AI transparency: new entry at top of
`web/src/routes/ai-transparency.tsx` describing the wire-replay
feature once it ships.

## Testing

Unit (vitest):
- `packages/events`: seek a synthetic event stream containing
  `wire:set-circuit` at t=1000, 2000, 3000 ms. Assert that
  `WireSink.setCircuit` is called with the right JSON for each scrub
  position. Backward-seek test: scrub 2500 → 500 should call with the
  t=0 init or synthetic "empty circuit" snapshot.

Browser / `test:pipeline`:
- `packages/editor`: mount `Wire` with a canned `recording` of three
  circuit snapshots and assert the DOM shows the right number of
  elements at each playhead position.

Playwright (`web/e2e`):
- `web/e2e/record-wire-roundtrip.spec.ts` (new, admin-gated — needs
  an admin test cookie to stand up). Admin visits `/dev/record#<wire
  lesson id>`, clicks Start, places a battery + motor, drags a cable,
  clicks Stop, publishes. Reload the lesson page and assert the
  `recording:` id ends up in the metadata snippet.

## Risks & open questions

- **`HardwareCanvas` is `initial`-only (seed on mount, no parent-driven
  updates after).** The replay sink needs to update the circuit *and*
  the camera after mount. Two paths: (a) pass reactive `circuit` +
  `camera` signals into `HardwareCanvas` and add effects that
  re-sync local state when the signals change (same pattern for both),
  (b) remount the canvas on each `setCircuit` by keying on a counter.
  (a) is cleaner but needs a small refactor; (b) is a 5-line hack that
  makes every seek flash the canvas and loses camera continuity.
  Leaning (a); flag before implementing. The canvas author already
  anticipated this — the comment at
  `HardwareCanvas.tsx:173-176` says "Camera is owned here (not inside
  CircuitPreview) so it rides the same recordable state stream as the
  circuit itself. Pause → user pans → play: reassigning `camera`
  snaps the view back to the recorded value." The design intent is
  already there; the API surface just needs to catch up.
- **Autosave vs. replay.** In the student-facing lesson route, the
  `WireLessonView` persists `hardware.json` to the project via
  `ProjectPersist`. During replay, the sink would write to the
  canvas *display* but must NOT write to the vfs — otherwise watching
  a recording silently overwrites the student's own circuit. The
  recording-mode Wire variant needs to short-circuit the vfs write,
  same way `CodeRunner` already pauses `bindRecorder` during playback.
- **Bundle size on long takes.** A 10-minute wire recording with an
  edit every 2s = 300 events × ~5 KB = 1.5 MB raw. Gzipped
  (worker-side when uploading? R2's content-encoding?) should land at
  150-300 KB. If this proves too chunky in practice, next optimization
  is a simple heuristic: coalesce `wire:set-circuit` events within
  the same 250 ms window into the latest one at capture time.
- **Snapshot interleaving with existing code-replay snapshots.**
  Wire-mode bundles have NO code events, so the existing
  snapshot machinery is a no-op. Similarly code-mode bundles have no
  wire events. Mixed sessions aren't a thing yet (one mode per
  recording); the engine options just support both so the same engine
  instance can serve either.
- **Event-driven vs. snapshot-driven capture.** Explicitly rejected
  per user directive: *"we don't want to rerun wire stuff or auto
  place stuff."* Not revisiting even if bundles grow — the anti-drift
  property of snapshots is load-bearing. If bundles become a problem
  the response is capture-time coalescing (merge back-to-back
  `wire:set-circuit` events within a short window), not delta ops.

## Non-goals (v1)

- Mid-recording `wire:` events authored in the EditStage markers
  panel (e.g. "jump to this circuit state"). The existing Markers
  @ playhead panel is editor-only; wire-event insertion from the
  edit stage is out of scope. Playback only replays what was
  captured during the take.
- Per-pin highlight events (`wire:highlight-pin`). Highlights
  already have `target: string`; authors can type
  `wire:element:<uuid>` manually in the highlight-target field if
  they want, but a first-class pin highlighter is deferred.
- Student-authored wire recordings. The existing admin-only
  recorder constraint still holds — see `/dev/record`'s
  `requireAdmin` gate.
