# three.js scene plan — `@week0/three-scene`

Plan for the three.js layer that renders robots, fields, and game pieces
in-browser. Scope is **rendering only** — no physics (that's rapier3d in
the sim worker, see [`wpilib-sim/03-sim-engine-foundations.md`](./wpilib-sim/03-sim-engine-foundations.md)),
no input routing, no HAL. This package owns the Object3D tree and nothing
else.

Two abstractions drive everything:

- **`Robot`** — built **once** from a parameter object (drivetrain shape,
  dimensions, attachments). The build step composes an Object3D from GLTF
  parts. After build it exposes a pose API (`setChassisPose`, `setWheelAngles`,
  `setJointAngles`) that the snapshot decoder calls every frame. Zero
  per-frame allocation after build.
- **`World`** — composes a `Robot`, a field, lights, camera, and a flat list
  of other objects (game pieces, zones, HUD meshes). Owns the `THREE.Scene`
  + `THREE.WebGLRenderer` and the per-frame render loop.

Both work the same whether they render on the main thread (Storybook,
lesson hero shots, playground pages) or on an `OffscreenCanvas` inside the
sim worker. No DOM assumptions in the package.

## Why a new package

- The wpilib-sim phase 3 doc sketches a `packages/sim-three` package tightly
  coupled to the sim worker protocol (postcard, MessageChannel, snapshot
  format). That's rendering **plumbing**. This package is rendering
  **composition**: a Robot/World abstraction that can also drive a static
  hero render in `web/`, a Storybook knob-driven caricature, or a
  `content/` MDX figure.
- Keeping composition in its own package lets lesson content and editor
  variants reach for a `Robot` without pulling in sim-worker code.
- `packages/sim-three` becomes thin: it owns the worker entry, the
  OffscreenCanvas handshake, and the postcard decoder — nothing else. It
  depends on `@week0/three-scene` for the actual scene.

## Package layout

```
packages/three-scene/
├── package.json                 # @week0/three-scene
├── src/
│   ├── index.ts                 # public exports
│   ├── robot/
│   │   ├── types.ts             # RobotParameters, Drivetrain, Attachment
│   │   ├── build.ts             # buildRobot(params): Promise<Robot>
│   │   ├── robot.ts             # Robot class (pose API, dispose)
│   │   └── parts/               # per-part builders (chassis, wheels, arm, …)
│   │       ├── chassis.ts
│   │       ├── drivetrain-tank.ts
│   │       ├── drivetrain-mecanum.ts
│   │       ├── drivetrain-swerve.ts
│   │       ├── bumpers.ts
│   │       └── attachment-arm.ts
│   ├── world/
│   │   ├── types.ts             # WorldDescription, FieldDesc, CameraConfig
│   │   ├── world.ts             # World class (scene, render, add/remove)
│   │   ├── field.ts             # field mesh builder
│   │   ├── lights.ts            # lighting rig presets
│   │   └── camera.ts            # orbit / follow / fixed camera modes
│   ├── assets/
│   │   ├── gltf-cache.ts        # shared GLTF loader + cache
│   │   ├── registry.ts          # catalog name → asset URL
│   │   └── fallback.ts          # magenta box for missing GLTFs
│   ├── render/
│   │   ├── renderer.ts          # WebGLRenderer wrapper (canvas or
│   │   │                        # OffscreenCanvas), resize handling
│   │   └── loop.ts              # requestAnimationFrame / manual tick
│   └── debug/
│       ├── axes.ts              # xyz gizmo
│       └── wireframe.ts         # zone wireframes
├── assets/                      # GLTF source files (see "Where GLTFs live")
│   ├── robot/
│   │   ├── chassis-frame.glb
│   │   ├── wheel-colson.glb
│   │   ├── wheel-mecanum.glb
│   │   ├── wheel-swerve-module.glb
│   │   └── bumpers.glb
│   ├── field/
│   │   └── flat-carpet.glb
│   └── piece/
│       └── cube.glb
├── test/
│   ├── robot-build.test.ts
│   └── world-compose.test.ts
└── tsconfig.json
```

## Robot abstraction

A `Robot` is built once and mutated per frame. Build is async (GLTF
fetches); mutation is sync and allocation-free.

### Parameters

```ts
// packages/three-scene/src/robot/types.ts
export type Drivetrain =
  | { kind: "tank"; wheelCount: 4 | 6; wheelRadius: number; trackWidth: number }
  | { kind: "mecanum"; wheelRadius: number; trackWidth: number; wheelBase: number }
  | { kind: "swerve"; moduleCount: 4; wheelRadius: number; trackWidth: number; wheelBase: number };

export type Attachment =
  | { kind: "arm"; segments: Array<{ length: number; axis: "pitch" | "yaw" | "roll" }>; mountAt: Vec3 }
  | { kind: "elevator"; stages: number; maxHeight: number; mountAt: Vec3 }
  | { kind: "intake"; width: number; mountAt: Vec3 };

export type RobotParameters = {
  frame: { width: number; length: number; height: number };
  mass: number;                     // kg; three-scene doesn't use it,
                                    // but keep it here so the sim and the
                                    // renderer share one param object
  drivetrain: Drivetrain;
  bumpers?: { color: string; team?: "red" | "blue" };
  attachments?: Attachment[];
  cosmetics?: { chassisColor?: string; wheelColor?: string };
};
```

### Build

```ts
// packages/three-scene/src/robot/build.ts
export async function buildRobot(
  params: RobotParameters,
  cache: GltfCache,
): Promise<Robot> {
  const root = new THREE.Object3D();
  root.name = "robot";

  const chassis = await buildChassis(params.frame, params.cosmetics, cache);
  root.add(chassis);

  const drive = await buildDrivetrain(params.drivetrain, cache);
  chassis.add(drive.group);        // drive.group is the wheel group; it
                                   // hangs off the chassis so it inherits
                                   // chassis pose for free

  const attachmentHandles: Record<string, AttachmentHandle> = {};
  for (const att of params.attachments ?? []) {
    const handle = await buildAttachment(att, cache);
    chassis.add(handle.group);
    attachmentHandles[attachmentKey(att)] = handle;
  }

  if (params.bumpers) chassis.add(await buildBumpers(params.bumpers, cache));

  return new Robot({ root, chassis, drive, attachmentHandles, params });
}
```

The build is **idempotent per params object** — a `Robot` instance represents
one parameter set. Changing parameters means building a new `Robot` and
disposing the old one; we don't support mutable params.

### Pose API

```ts
// packages/three-scene/src/robot/robot.ts
export class Robot {
  readonly root: THREE.Object3D;
  readonly params: RobotParameters;

  setChassisPose(position: Vec3, rotation: Quat): void;
  setWheelAngles(angles: Float32Array): void;      // length matches drivetrain
  setModuleSteer(angles: Float32Array): void;      // swerve only; no-op otherwise
  setJointAngle(attachmentKey: string, jointIndex: number, radians: number): void;

  dispose(): void;                                  // frees geometries + textures
}
```

Hot path contract: `setChassisPose` + `setWheelAngles` run every rendered
frame. They must only touch `object.position.copy(...)`,
`object.quaternion.copy(...)`, `object.rotation.x = …` — no `new`, no array
allocation, no string lookup past build.

### No sim coupling

The Robot does not know about rapier3d, HAL, snapshots, or Java. The sim
worker's snapshot decoder calls the pose API; the Robot exposes nothing
else. If a snapshot format changes, only the decoder changes — the Robot
API is stable.

## World abstraction

`World` composes one `Robot`, a field, lights, a camera controller, and
zero or more "other objects" (game pieces, scoring zones, debug gizmos).

### Description

```ts
// packages/three-scene/src/world/types.ts
export type WorldDescription = {
  field: FieldDesc;                 // mesh + surface tint
  lighting: LightingPreset;         // "studio" | "field" | "flat"
  camera: CameraConfig;             // orbit | follow { target: "robot" } | fixed
  objects?: Array<WorldObjectSpec>; // game pieces, decor
  zones?: ZoneDesc[];               // wireframe-only
  hud?: HudConfig;                  // optional overlay
  debug?: { axes?: boolean; stats?: boolean };
};

export type WorldObjectSpec = {
  id: string;
  catalog: string;                  // e.g. "piece/cube"
  initial: { position: Vec3; rotation: Quat };
  tint?: string;
};
```

### Construction

```ts
// packages/three-scene/src/world/world.ts
export class World {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly robot: Robot;

  static async create(opts: {
    canvas: HTMLCanvasElement | OffscreenCanvas;
    robot: Robot;
    description: WorldDescription;
    cache?: GltfCache;
  }): Promise<World>;

  // Per-frame
  setObjectPose(id: string, position: Vec3, rotation: Quat): void;
  render(): void;

  // Dynamic
  addObject(spec: WorldObjectSpec): Promise<void>;
  removeObject(id: string): void;

  dispose(): void;
}
```

`World.render()` is the single render entry point — it does not start its
own rAF loop. Callers (main-thread host, sim worker) drive the loop.
`render/loop.ts` provides a `startRenderLoop(world)` helper for the common
case; the sim worker opts out and renders on each snapshot delivery.

### What `World` does not do

- No physics. Snapshot decoders call `robot.setChassisPose` + `world.setObjectPose`.
- No input. Keyboard/gamepad handling lives in the editor variant.
- No layout. The host decides how big the canvas is; `World` listens for
  `resize` only when passed a DOM canvas; worker-side resize is a message.
- No scoring, no match timer. HUD is a pass-through text/mesh layer; game
  logic lives in the sim.

## Asset handling

### Where GLTFs live

Two options, decide before writing code:

- **Bundled in `packages/three-scene/assets/`**, imported through Vite's
  `?url` so hashing + cache-busting work. Pro: offline-friendly, no infra.
  Con: bundle grows with every new part; branch builds pay the full size.
- **Hosted in R2**, resolved through a catalog like the teavm compiler
  artifacts (see CLAUDE.md "`just build-teavm`"). Pro: scales to many
  parts cheaply. Con: requires signing + an R2 upload tool before a part
  is usable.

Lean toward **bundled** for the first N parts (<10 MB total) and switch to
R2 only when the asset catalog genuinely outgrows that. The `@week0/offline`
package (plans/08-offline-package.md) will capture whichever we pick.

### GLTF cache

```ts
// packages/three-scene/src/assets/gltf-cache.ts
export class GltfCache {
  async load(catalog: string): Promise<THREE.Object3D>; // returns a clone
  dispose(): void;
}
```

Keyed by catalog name. Loads once, clones on every `load()` call so each
instance has its own transforms. Skeletal meshes clone via
`SkeletonUtils.clone`; static meshes clone via `Object3D.clone(true)`.
Missing asset → log once, return a magenta `BoxGeometry` so the scene
still renders. Lifts directly from the phase-3 sketch; nothing novel.

### Registry

```ts
// packages/three-scene/src/assets/registry.ts
export const ASSET_URLS: Record<string, string> = {
  "robot/chassis-frame": new URL("../../assets/robot/chassis-frame.glb", import.meta.url).href,
  "robot/wheel-colson": new URL("../../assets/robot/wheel-colson.glb", import.meta.url).href,
  // …
};
```

Registry is the only place paths appear. Builders reference catalog names.

## Integration points

### Sim worker (`packages/sim-three`)

Thin consumer. Worker entry creates a `GltfCache`, calls `buildRobot(params)`
on scene-init, then `World.create({ canvas: offscreen, robot, description })`,
then on each snapshot bytes:

```ts
decodeSnapshot(bytes, (chassis, wheels, jointsByAtt, objects) => {
  robot.setChassisPose(chassis.position, chassis.rotation);
  robot.setWheelAngles(wheels);
  for (const [key, joints] of Object.entries(jointsByAtt)) {
    for (let i = 0; i < joints.length; i++)
      robot.setJointAngle(key, i, joints[i]);
  }
  for (const { id, position, rotation } of objects)
    world.setObjectPose(id, position, rotation);
  world.render();
});
```

That is the entire sim-worker rendering surface. Everything else is the
scene-init handshake described in phase 3.

### Lesson content (`content/`)

MDX figures (`<RobotFigure params={…} angle={…} />`) can mount a
main-thread `World` and render one frame as a hero image. Lives in
`@week0/editor` or a new `content/lib` helper — out of scope for this
plan beyond "the API supports it."

### Editor variants (`packages/editor`)

`Simulate.tsx` eventually renders a sim viewport pane. That pane:

1. Allocates a `<canvas>`.
2. Calls `transferControlToOffscreen()`.
3. Posts the handle + scene-init to the sim worker.

It never imports `@week0/three-scene` directly in the hot path — the
worker does. (A main-thread fallback for environments without
OffscreenCanvas support would import it; keep the fallback in
`packages/sim-three` rather than fattening `Simulate.tsx`.)

### Storybook

One story per part under `packages/three-scene/src/robot/parts/*.stories.tsx`
(main-thread render, orbit camera), plus one "assembled robot" story that
takes `RobotParameters` as controls. Covers visual regression and gives
designers a sandbox without spinning up the sim.

## Dependencies

- `three` (pin to one minor; Solid doesn't care, but we don't want silent
  renderer behavior changes mid-lesson).
- `@types/three` in devDependencies.
- No `three-stdlib`, no `three/examples/jsm/*` glob imports — pull
  controls (OrbitControls), loaders (GLTFLoader), and SkeletonUtils
  explicitly from `three/examples/jsm/...`. If one of them pulls in
  something we don't want (OrbitControls reaches for DOM events),
  vendor it or write a Solid-native replacement.
- No `@react-three/*`. This is Solid.

## Testing

- `packages/three-scene` has native-ish headless tests via `three` + a
  mock `WebGLRenderingContext` (`three`'s own tests use this). Verify
  Object3D tree shape and pose propagation without a real GPU:
  - `robot-build.test.ts` — `buildRobot(params)` produces the expected
    wheel count, bumper mesh exists iff `params.bumpers`, attachment
    joints are addressable by key.
  - `world-compose.test.ts` — `World.create` wires one `Robot` under
    `scene`, `WorldObject` adds append to a known group, `removeObject`
    unlinks and disposes geometry.
  - `pose-api.test.ts` — `setChassisPose` + `setWheelAngles` call the
    Object3D minimum API and do not allocate (heap-usage assertion via
    `process.memoryUsage` delta on 10k calls). Allocation-free hot path
    is a contract, not a nice-to-have.
- Visual regression: Chromatic story for assembled robot + per-part
  stories. The Storybook addon-vitest project will run these in the
  Playwright browser.
- Phase-3 browser integration test already covers the sim-worker path
  end-to-end; no duplicate test here.

## Verification

Phase is done when:

1. `pnpm --filter @week0/three-scene test` passes with the three test
   files above.
2. `pnpm storybook` shows an assembled robot with working knob controls
   (drivetrain kind, wheel count, bumper color, add/remove arm).
3. `packages/sim-three/worker.ts` imports `@week0/three-scene` and the
   phase-3 `web/tests/sim-foundations.test.ts` still passes.
4. Allocation-free pose test asserts `< 1 KB` growth over 10k pose updates.
5. AI transparency log appended per CLAUDE.md.

## Scope explicitly OUT

- **Physics integration.** This package has no awareness of rapier3d.
- **Replay recorder / scrubber.** Separate phase in wpilib-sim (phase 9).
- **Input routing.** Keyboard/gamepad reach the sim, not the renderer.
- **Field authoring tools.** Fields are hand-authored GLTFs + a small
  `FieldDesc` object; no in-browser editor.
- **Dynamic reparameterization.** Changing `RobotParameters` requires a
  new `Robot` build + dispose. No live mutation.
- **Advanced materials.** PBR as GLTF authors provide; no runtime
  material editing.
- **Post-processing.** No bloom, no SSAO, no tone mapping knobs beyond
  three's defaults.

## Open questions

1. **Asset hosting.** Bundle vs R2 — see "Where GLTFs live." Decision
   needed before the first non-trivial part lands; cheap to flip while
   the catalog is small.
2. **Camera controls on main thread.** OrbitControls pulls DOM events
   directly; fine for Storybook, awkward for the sim's OffscreenCanvas
   path. Options: (a) Solid-native rewrite of OrbitControls; (b) keep
   OrbitControls main-thread-only; (c) drive camera from input events
   relayed into the worker. Lean (b) until the sim needs orbit; then
   (c).
3. **Swerve module articulation.** Treat each swerve module as its own
   sub-GLTF with a steer joint, or build modules procedurally from a
   wheel GLTF + a bracket GLTF? Procedural scales better to variants
   (MK4i vs MK4c vs custom), but costs a first-time build.
4. **Does `World` own lighting, or does the field GLTF carry baked
   lights?** Baked is simpler but prevents re-theming. Lean preset
   lighting rig with `LightingPreset` enum; author GLTFs lit-flat.
5. **Thread-local `THREE.Cache`.** three.js has a module-level `Cache`
   singleton. If a main-thread render and a worker render both load the
   same GLTF URL, do we want them to share bytes (via `Cache`), or is
   per-realm caching fine? Per-realm is easier and almost certainly
   enough; flag if bundle inspection shows heavy duplication.

## Relationship to other plans

- [`wpilib-sim/03-sim-engine-foundations.md`](./wpilib-sim/03-sim-engine-foundations.md)
  — defines the sim worker protocol this package serves. The phase-3 doc
  sketched a `packages/sim-three` package; after this plan lands, split
  that into `@week0/three-scene` (composition, this doc) + a trimmed
  `@week0/sim-three` (worker entry + postcard decoder).
- [`wpilib-sim/05-drivetrains.md`](./wpilib-sim/05-drivetrains.md) —
  defines tank / mecanum / swerve physics. `RobotParameters.drivetrain`
  here is **render-only** shape; the sim reads a sibling field from the
  same params object for physics.
- [`wpilib-sim/06-hardware-mapping.md`](./wpilib-sim/06-hardware-mapping.md)
  — `hardware.json` carries CAN IDs, not geometry. `RobotParameters` is
  the geometry/cosmetics companion; the two files together describe one
  robot.
- [`plans/08-offline-package.md`](./plans/08-offline-package.md) — the
  offline package will include GLTF URLs in its asset graph once this
  plan is implemented.
