# Hardware builder scaffold — `packages/hardware`

Scaffold plan for a hardware builder. Grounded in
`hardware-ref/investigation/*` (the Java `tko-electronics-sim` reference).
Scope here is deliberately a scaffold — the smallest surface that lets us
place five device kinds, wire them together, and round-trip to JSON.
Simulation, DRC, undo/redo are **out of scope** for v0.

**Status.** Data layer landed in `packages/hardware/src/{types,registry,
circuit,validation,serialize,uuid,devices/*}.ts`. 41 unit tests covering
circuit helpers, validation (11 issue codes), and serialization
round-trip. The editor/caricature/Solid layers remain unbuilt — the
sections below describe what they will look like.

## Goals (v0)

1. A new workspace package `@week0/hardware` (headless, per
   `CLAUDE.md`'s component-ownership rule).
2. **Programmatic** device definitions — no runtime JSON fetch, no asset
   scripts. One `const DEVICES: Record<HardwareKind, DeviceConfiguration>` registry, typed,
   tree-shakable.
3. A **UUID-keyed map** circuit document that round-trips to JSON — exactly
   the shape the user requested, not the investigation's `hardware[] +
cables[]` split (see §Circuit shape).
4. **SVG caricature** rendering — stylized generic shapes with prominent
   connection pads, not photographic sprites. Components are data-driven
   from `DeviceConfiguration` so a new device = one registry entry + one small Solid
   caricature component (or the fallback generic renderer).
5. An **SVG drag/drop editor** (Solid-native, no canvas, no `monaco-vscode`
   analogue) supporting: palette → canvas placement, drag to move, click
   pin-to-pin to create a connection, delete.
6. Support five device kinds in the registry: `roborio`, `pdh`,
   `motor-controller`, `dc-motor`, `battery`. `roborio` is placeholder —
   expect to swap it for a different controller once the curriculum decides;
   the registry entry should be a one-line-and-a-caricature replacement.

### Non-goals (v0)

- Cable polylines / waypoints. Connections are straight pin-to-pin in v0
  (see §Simplifications).
- DRC validators, LED states, hover errors.
- Rust simulator / Web Worker bridge.
- Undo/redo, autosave, remote persistence.
- Rotation, flip, multi-select, rubber-band, pan/zoom (plain untransformed
  SVG for v0; pan/zoom is a small follow-up).
- Gauge compatibility checks or named wire palette.
- Lesson wiring / `web/` integration. The package stands alone and gets a
  Storybook story.

## Component ownership (per `CLAUDE.md`)

- Everything in `packages/hardware/src/` is **headless**: props in, JSX
  out, no server functions, no router/auth, no context.
- If `web/` ever needs it, a thin `<AppHardwareBuilder/>` wrapper in `web/`
  reads context and passes data down. That wrapper is **not** part of this
  scaffold.
- No `Record<string, string>` VFS reinvention — the circuit document is
  its own typed shape, unrelated to `packages/vfs`.

## Package layout

Data layer (**landed**) is flat; no Solid dep. Editor + caricatures stay
unbuilt until v1.

```
packages/hardware/
├── package.json                 # @week0/hardware, private
├── tsconfig.json                # mirror packages/vfs
├── src/
│   ├── index.ts                 # public re-exports
│   ├── types.ts                 # WorldPosition, LocalPosition, LocalSize,
│   │                            #   HardwareKind, PinKind, PinSide,
│   │                            #   PinConfiguration, DeviceConfiguration,
│   │                            #   PinId, HardwareElement, Cable, Circuit
│   ├── registry.ts              # DEVICES: Record<HardwareKind, DeviceConfiguration>
│   ├── uuid.ts                  # crypto.randomUUID wrapper (testable seed)
│   ├── circuit.ts               # createCircuit, placeElement, moveElement,
│   │                            #   removeElement, connectCable, removeCable,
│   │                            #   canonicalizeWaypoints, pinWorldPosition
│   ├── validation.ts            # Issue union + validateCircuit /
│   │                            #   validateDeviceConfiguration / validateDeviceRegistry
│   ├── serialize.ts             # toJSON / fromJSON (hand-written type guards)
│   └── devices/
│       ├── battery.ts
│       ├── pdh.ts
│       ├── roborio.ts           # placeholder controller
│       ├── motor-controller.ts
│       └── dc-motor.ts
└── test/
    ├── circuit.test.ts
    ├── validation.test.ts
    └── serialize.test.ts
```

Deferred to v1 (editor layer):

```
packages/hardware/
├── src/
│   ├── caricatures/
│   │   ├── index.ts             # HardwareKind -> Solid component
│   │   ├── Generic.tsx          # fallback: reads DeviceConfiguration, renders body + pins
│   │   └── {Roborio,Pdh,MotorController,DcMotor,Battery}.tsx   # optional overrides
│   └── editor/
│       ├── HardwareBuilder.tsx  # <Palette> + <Canvas>
│       ├── Palette.tsx          # list of kinds; drag source
│       ├── Canvas.tsx           # <svg> root, hardware + connections + overlay
│       ├── DeviceInstance.tsx   # per-placed-element: caricature + draggable
│       ├── Pin.tsx              # headless pin with hit area
│       ├── ConnectionLayer.tsx  # path per cable (reactive)
│       ├── OverlayLayer.tsx     # in-progress cable, drag ghost (local signals)
│       └── hooks.ts             # useDrag, useConnect
└── stories/
    └── HardwareBuilder.stories.tsx
```

### Convention notes

- Caricatures live beside the editor rather than inside each device file so
  the device file stays data-only (consumed by both the TS layer and any
  future Rust port — the investigation calls this out).
- The **generic caricature** is enough for all five v0 devices — individual
  per-device caricature files are listed as optional overrides. Start with
  `Generic.tsx` only; add bespoke art later if a device reads badly.
- `editor/` is kept inside `packages/hardware` (not `packages/ui`) because
  its shape is domain-specific and not reusable chrome. `packages/ui` is
  for truly generic widgets. This matches the way editor variants live in
  `packages/editor`, not `packages/ui`.

## Circuit shape

The original ask was a UUID-keyed map of `{kind, config, connections}`
with connections living inside each element. Polylines (now in v0, per
§Wire routing below) force the waypoint list to live somewhere canonical
— mirroring it on both endpoints is drift-prone. So we promote cables to
a sibling map and keep the element's `connections` as a lightweight
adjacency index of cable ids:

```ts
// Canvas-world coords: element positions, cable waypoints.
interface WorldPosition {
  x: number;
  y: number;
}
// Element-local coords: pin offsets from an element's center.
interface LocalPosition {
  x: number;
  y: number;
}
// Device caricature bounding box, in world units.
interface LocalSize {
  width: number;
  height: number;
}

type Uuid = string; // crypto.randomUUID()
type HardwareKind =
  "roborio" | "pdh" | "motor-controller" | "dc-motor" | "battery";

// A fully-qualified pin reference. Used as the endpoint type on cables
// and anywhere we need to name a specific pin on a specific element.
interface PinId {
  element: Uuid;
  pin: string; // pin id within the element's DeviceConfiguration
}

interface HardwareElement {
  kind: HardwareKind;
  position: WorldPosition; // element center in world coords
  config: Record<string, never>; // empty in v0, reserved per-kind later
  // Pin id on *this* element -> cable ids wired to it. List (not single)
  // because a bus pin like battery+ or PDH out+ can fan out.
  connections: Record<string, Uuid[]>;
}

interface Cable {
  // `left` / `right` is an arbitrary canonical ordering (not spatial —
  // a cable can run top-to-bottom). Invariant: `left.element` lex-sorts
  // <= `right.element`. Keeps `toJSON` byte-deterministic and gives
  // helpers a stable way to dedup / look up.
  left: PinId;
  right: PinId;
  // Full orthogonal polyline from `left`'s pin to `right`'s pin.
  // Length >= 2. Every consecutive pair shares x or y.
  // `waypoints[0]` co-locates with `left`'s pin world position;
  // `waypoints[last]` with `right`'s.
  waypoints: WorldPosition[];
}

interface Circuit {
  version: 1;
  elements: Record<Uuid, HardwareElement>;
  cables: Record<Uuid, Cable>;
}
```

### Why pin **ids**, not pin indices

The reference uses integer port indices and warns that `check()` methods
reference specific port numbers (see `02-data-model.md`). For a scaffold
authored by a human we'd rather say `"can-h"` than `0`. Pin ids are
declared once in `DeviceConfiguration.pins[i].id` and never change.

### Invariants (enforced by `document.ts` helpers)

- Every cable id in `elements[x].connections[pin]` references a cable in
  `cables` whose `left` or `right` points back to `(x, pin)`.
- Every `cable.left` / `cable.right` has a matching entry in the
  element's `connections[pin]` list.
- `cable.waypoints.length >= 2`.
- **Orthogonal**: for every `i`, either
  `waypoints[i].x === waypoints[i+1].x` or
  `waypoints[i].y === waypoints[i+1].y`.
- Endpoint waypoints match the pin's world position within epsilon
  (world pin pos = element position + `DeviceConfiguration.pins[i].position`).
- Canonicalization on save: zero-length segments dropped; three
  collinear points on the same axis collapsed to the two outer ones.

### Shape rationale (vs. inline waypoints)

The alternative was keeping `connections` as `ConnectionRef[]` with each
ref carrying its own `waypoints: WorldPosition[]`, mirrored (reversed) on the far
side. It works and keeps the "all connection data in the element" shape,
but every segment edit has to update two arrays in sync and reversal
mistakes don't surface until load. A canonical `cables` map eliminates
the mirroring class of bugs; the element's `connections` stays as the
adjacency index, just with cable ids instead of inlined endpoints.

### Serialization

- `toJSON(circuit)` returns plain JSON, keys sorted (deterministic for
  diffs / cache keys), waypoint coords rounded to one decimal.
- `fromJSON(raw)` validates in order:
  1. Shape schema (zod/valibot — grep for an existing dep first).
  2. Every `cable.left.element` / `cable.right.element` exists in
     `elements`.
  3. Every `cable.{left,right}.pin` exists in that element's
     `DeviceConfiguration.pins`.
  4. Symmetry: every cable has matching entries in both elements'
     `connections[pin]` lists.
  5. Orthogonality + endpoint-anchor check.
  6. Unknown `kind` → hard error.
- No `.tko` importer. We are not reading Java saves.

## Device definitions

```ts
interface PinConfiguration {
  id: string; // "can-h", "pwr+", "m+", "m-"
  label?: string; // optional human label on the caricature
  position: LocalPosition; // offset from element center, world units
  // Which edge of the device body the pin sits on. Caricature-only hint
  // (visually places the pin stub + label on the right edge). Not used
  // by wire routing — wires are user-drawn waypoint-by-waypoint, not
  // auto-routed off pin direction.
  side?: "left" | "right" | "top" | "bottom";
  // Loose compatibility tag for pin colouring. Kept as freeform strings
  // so adding a kind doesn't require editing an enum.
  kind: "power" | "ground" | "can" | "pwm" | "motor" | "signal";
}

interface DeviceConfiguration {
  kind: HardwareKind;
  displayName: string;
  size: LocalSize; // caricature bounding box in world units
  pins: PinConfiguration[];
  // Future: validators, default per-kind config, sim behaviour. Not v0.
}
```

Registry (one file per device, re-exported from `registry.ts`):

```ts
export const DEVICES: Record<HardwareKind, DeviceConfiguration> = {
  roborio: roborioDef,
  pdh: pdhDef,
  "motor-controller": motorControllerDef,
  "dc-motor": dcMotorDef,
  battery: batteryDef,
};
```

### v0 pin sets (minimum viable)

Deliberately coarse — enough to demonstrate wiring, not realistic for
curriculum use. We will edit these when the controller choice settles.

| Kind               | Pins (id — kind)                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `battery`          | `pos` — power, `neg` — ground                                                                                    |
| `pdh`              | `in+` — power, `in-` — ground, `out0+ .. out3+` — power, `out0- .. out3-` — ground, `can-h` — can, `can-l` — can |
| `roborio`          | `pwr+` — power, `pwr-` — ground, `can-h` — can, `can-l` — can, `pwm0` — pwm                                      |
| `motor-controller` | `pwr+` — power, `pwr-` — ground, `can-h` — can, `can-l` — can, `m+` — motor, `m-` — motor                        |
| `dc-motor`         | `m+` — motor, `m-` — motor                                                                                       |

Caricature positions follow the natural read of a schematic: power
terminals on one side, signal/CAN on the other. Exact pixel coords settle
in the SVG passes; the `DeviceConfiguration.pins[i].position` is the single source of
truth so they stay in sync with hit-testing.

## SVG caricature rendering

Per the user's call: **caricatures, not photographs.** Rules:

1. One `<Generic/>` caricature reads `DeviceConfiguration` and draws:
   - A rounded rectangle body (`def.size`).
   - The device `displayName` centred in the body.
   - A labelled `<Pin/>` at each `def.pins[i].position`.
2. Per-device overrides (`Roborio.tsx`, etc.) are **optional**. They can add
   decorative art (a stripe, an icon) around the generic body. They **must
   still render pins from `DeviceConfiguration`** — pins never move between the
   caricature file and the registry; registry wins.
3. Pin visual = small filled circle, gauge-independent in v0. Hit area is
   a larger `pointer-events: all` transparent circle on top — the
   `07-svg-rendering-dynamics.md` trick, scaled down (no gauge math needed
   yet).
4. Pin fill colour keyed off `PinConfiguration.kind` via a tiny palette in
   `caricatures/palette.ts`. A few named CSS vars matching the themes
   package convention (no raw hex in TSX per `plans/README.md`).
5. No rotation / flip in v0. Caricatures render axis-aligned.

### Why generic first

Sizing, positioning, and hit-testing are the hard part. Art is cheap. One
generic caricature that reads the registry correctly beats five bespoke
components that each re-invent the pin layout.

## Editor / interaction model

Scaled-down version of the investigation's kernel (`06-ui-interaction-model.md`).
We **don't** build the full event kernel in v0, but we respect its two
rules so promoting to the kernel later is a rewrite of one file, not a
teardown:

- **Rule 1 — No direct mutation from handlers to the store.** Handlers
  call helpers in `circuit/document.ts` (`placeElement`, `moveElement`,
  `connect`, `disconnect`, `remove`). Those helpers own the `setStore` /
  produce call.
- **Rule 2 — Ephemeral gesture state stays in local signals**, not in the
  circuit store. Drag position, in-progress connection anchor, hover
  highlights — all local `createSignal`s inside `OverlayLayer` / hooks.

### Interactions (v0)

| Gesture                                               | Result                                                                                                             |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Drag from palette entry → canvas                      | `placeElement(kind, worldPos)`                                                                                     |
| Pointerdown on device body → drag → up                | `moveElement(id, worldPos)` on commit                                                                              |
| Click pin → click empty canvas → … → click target pin | each click commits one waypoint; final pin click commits the cable via `connectCable(a, pinA, b, pinB, waypoints)` |
| Escape / right-click during wire placement            | cancel; no cable created                                                                                           |
| Click cable + press Del                               | `removeCable(cableId)`                                                                                             |
| Select device + press Del                             | `removeElement(id)` cascades: deletes every cable that touched it                                                  |

No multi-select, no marquee, no context menu, no segment drag-to-adjust
in v0. To re-route a cable you delete and re-draw.

### Wire placement constraints

- First click starts from a pin → wire is anchored.
- Each subsequent segment (committed waypoint → cursor) is constrained to
  **horizontal or vertical**: snap to whichever axis has the larger delta
  from the last committed waypoint.
- Clicking commits the current preview endpoint as a waypoint and starts
  the next segment from there.
- Clicking a pin while a wire is in progress commits the final segment to
  that pin's world position and creates the cable.
- Clicking the same pin the wire started from or trying to click into a
  pin on the opposite axis mid-segment: the serializer canonicalizer will
  drop zero-length and collinear segments on save, so stray clicks are
  cosmetic noise, not data corruption.
- Waypoint snap to a grid (default spacing 10 world units) — small,
  cheap, makes layouts tidy without feeling restrictive.

### Store

`createStore<Circuit>` from `solid-js/store`. Wrapped by a `useCircuit()`
hook that returns `{ circuit, actions }` so views never see the raw setter.
No kernel, no reducer, no undo stack — the actions on `document.ts` are
plain functions over `setStore`.

### Cable rendering

One `<path>` per cable, inside a `<g data-cable-id="…">`. `d` is
generated from `cable.waypoints` as `M x0 y0 L x1 y1 L x2 y2 …` with
`stroke-linejoin="round"` so elbows look clean without arc math.
Wrapped in a wider transparent sibling `<path>` for whole-cable
hit-testing (`pointer-events: stroke`, `stroke-width: 12`) — the
`07-svg-rendering-dynamics.md` pattern.

Per-segment hit areas (invisible `<line>` elements inside the same `<g>`
with `data-segment-index`) are deferred — not needed until drag-a-segment
editing lands.

In-progress cable lives in `OverlayLayer` as local signals:

```ts
const [anchor, setAnchor] = createSignal<{ element: Uuid; pin: string } | null>(
  null,
);
const [committed, setCommitted] = createSignal<WorldPosition[]>([]); // waypoints so far
const [cursor, setCursor] = createSignal<WorldPosition | null>(null); // orthogonal-snapped
```

Preview renders as `[...committed(), snappedCursor()]` joined into a
dashed polyline. `snappedCursor()` is a `createMemo` that takes the raw
pointer world position and snaps it to the axis with the larger delta
from `committed().at(-1)`.

## Storybook story

Single story: `HardwareBuilder/Blank` renders the full builder with the
five devices in the palette and an empty canvas. A second story
`HardwareBuilder/SeededBasicDrivetrain` passes a pre-built circuit prop
(battery → PDH → motor controller → dc motor, roborio idle on the CAN bus)
so reviewers can see wiring without having to drag.

Lives under `packages/hardware/stories/`, picked up by the existing
Storybook config in `web/.storybook/main.ts`. No Vitest project
integration in v0.

## Verification

- `pnpm --filter @week0/hardware typecheck` passes.
- Storybook: `pnpm --filter week0-web storybook` opens, both
  stories render, drag-place works, pin-to-pin connect works, delete works.
- Unit tests under `packages/hardware/src/circuit/__tests__/`:
  - `toJSON ∘ fromJSON = identity` (round-trip).
  - `fromJSON` rejects asymmetric connections, dangling refs, unknown
    kinds, unknown pin ids.
  - `connect / disconnect` maintains symmetry.
- Per `CLAUDE.md`: a frontend change is not done until Playwright exercises
  it. Scope that to v1 once the builder wires into a route. For v0 the
  Storybook interaction is the proof.
- AI transparency log entry in `web/src/routes/ai-transparency.tsx` when
  v0 lands.

## Simplifications and their follow-ups

| v0 simplification                      | Follow-up                                                      |
| -------------------------------------- | -------------------------------------------------------------- |
| No segment drag-to-adjust              | Grab-and-drag segment editing with endpoint pinning            |
| No auto-routing                        | Optional L / Z shape on connect, using `PinConfiguration.side` |
| No obstacle avoidance                  | A*-on-grid routing that steers wires around devices            |
| Wires can cross each other / jump dots | Crossover hop glyph at intersections                           |
| No DRC / validators                    | Port investigation §04's `Issue` layer                         |
| No LED / sim state                     | Rust worker per investigation §05                              |
| No rotation / flip                     | 90° ratchet per Flippable mixin (invalidates wires)            |
| No pan / zoom                          | Single `<g transform>` wrapper                                 |
| Local-signal gestures, plain store     | Promote to event kernel (§06) when needed                      |
| One generic caricature for all 5 kinds | Bespoke caricatures per device                                 |
| `roborio` is a placeholder controller  | Swap once curriculum settles on a controller                   |

## Open questions to settle before implementing

1. **Controller identity.** The user flagged `roborio` as temporary. Which
   controller replaces it, and does the pin set change meaningfully? If
   the answer lands before implementation, skip the `roborio` scaffold and
   name the real controller from the start.
2. **Validation library.** Does the repo already have zod or valibot in a
   nearby package? Grep before adding. If neither, a hand-written type
   guard in `serialize.ts` is fine for v0's tiny schema.
3. **Caricature palette source.** Reuse `@week0/themes` CSS vars,
   or carry a local palette file? `themes` is already landed (phase 1
   `plans/01-theme.md`) — preferred, but confirm there's a public export
   for pin colours.
4. **Package tsconfig.** Mirror `packages/vfs` (plain) or `packages/ui`
   (Solid peer dep)? `ui` matches since caricatures are Solid JSX.

None of these block scaffolding — defaults are sensible — but the
controller question is worth asking before writing the `roborio` file that
is about to be deleted.
