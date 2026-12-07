# Phase 3 — Sim engine foundations

## Context

By this phase we have a working HAL bridge (phase 1) and a virtual clock
(phase 2). The clock advances when Java says so but nothing listens on
the engine side. Phase 3 builds the engine proper: rapier3d world, one
dynamic body (the robot chassis), snapshot encoding, scene-init
emission, and the sim worker + three.js renderer that consumes both.

End deliverable: Java writes to a motor output; chassis translates in
the rapier3d world; three.js draws it on an OffscreenCanvas transferred
from the main thread. No wheels, no friction, no pickups — just a brick
on a plane that responds to motor outputs. Phase 4 makes the wheels
real.

## Engine structure

```
crates/wpilib_sim/src/
├── lib.rs                       # pub Sim; create, tick, inject, snapshot
├── clock.rs                     # virtual clock (phase 2)
├── world.rs                     # rapier3d world setup + step
├── chassis.rs                   # chassis body (mass, inertia, linear drive placeholder)
├── entities.rs                  # catalog (Entity enum, GLTF path, collider)
├── proto/
│   ├── mod.rs
│   ├── scene.rs                 # SceneDescription + EntityInstance
│   └── snapshot.rs              # Snapshot per tick
├── levels/
│   ├── mod.rs                   # registry, LevelId → build fn
│   └── empty_field.rs           # smallest possible level: just a chassis
└── sim.rs                       # Sim: tick(), advance(target_us), take_snapshot()
```

### rapier3d integration

Link `rapier3d` (not the compat JS bindings) directly into
`wpilib_sim`. Use `f64` throughout (`cargo feature "f64"`) for
determinism. No parallelism (the sim is single-threaded anyway).

```toml
# crates/wpilib_sim/Cargo.toml
[dependencies]
rapier3d = { version = "0.22", features = ["f64"], default-features = false }
```

World setup (abridged):

```rust
pub struct World {
    pub bodies: RigidBodySet,
    pub colliders: ColliderSet,
    pub impulses: ImpulseJointSet,
    pub multibodies: MultibodyJointSet,
    pub narrow: NarrowPhase,
    pub broad: BroadPhase,
    pub ccd: CCDSolver,
    pub islands: IslandManager,
    pub pipeline: PhysicsPipeline,
    pub gravity: Vector3<f64>,
    pub integration: IntegrationParameters,
}

impl World {
    pub fn step(&mut self) {
        self.pipeline.step(
            &self.gravity,
            &self.integration,
            &mut self.islands,
            &mut self.broad,
            &mut self.narrow,
            &mut self.bodies,
            &mut self.colliders,
            &mut self.impulses,
            &mut self.multibodies,
            &mut self.ccd,
            None, None, &(),
        );
    }
}
```

`integration.dt = 1.0 / 4000.0` to match the 4 kHz tick from phase 2.

### Snapshot format

```rust
// crates/wpilib_sim/src/proto/snapshot.rs
#[derive(Serialize)]
pub struct Snapshot {
    pub virtual_time_us: u64,
    pub tick: u64,
    pub entities: Vec<EntityTransform>,
    pub score: ScoreState,
    pub match_phase: MatchPhase,
}

#[derive(Serialize)]
pub struct EntityTransform {
    pub id: u32,              // stable id assigned at scene-init
    pub position: [f32; 3],   // f32 OK for rendering; f64 only in physics
    pub rotation: [f32; 4],   // quaternion
    // Per-entity sub-transforms for articulated models (arm bones, etc)
    pub joints: Vec<[f32; 4]>,// empty for rigid entities
}
```

Encoded via **postcard**. Scratch buffer reused per tick (no per-frame
`Vec<u8>` allocation). Rough size: 24 B base + 32 B per entity. A field
with 10 entities = ~350 B per snapshot. At 50 Hz = 17.5 KB/s.

### Scene-init format

Sent once per level load (not per tick):

```rust
#[derive(Serialize)]
pub struct SceneDescription {
    pub level_id: &'static str,
    pub field: FieldDesc,                 // size, surface, background
    pub entities: Vec<EntityInstance>,    // initial placements
    pub zones: Vec<ZoneDesc>,             // wireframe-only
    pub camera: CameraHint,               // starting pos + follow target
    pub hud: HudConfig,                   // what to show in the overlay
}

#[derive(Serialize)]
pub struct EntityInstance {
    pub id: u32,
    pub catalog_name: String,             // "robot/box_v1", "piece/cube"
    pub initial_transform: [f32; 7],      // xyz + xyzw
    pub color_override: Option<[f32; 4]>, // tint, for duplicates
}
```

## Sim worker (new package)

```
packages/sim-three/
├── package.json                 # @week0/sim-three
├── index.html                   # not used by the worker; lives here so
│                                # dev/profiler can preview the scene
├── src/
│   ├── worker.ts                # worker entry
│   ├── scene.ts                 # SceneDescription → three.js scene
│   ├── entity-cache.ts          # GLTF loader + cache
│   ├── proto.ts                 # postcard decoder (hand-written or
│   │                            # generated from Rust types)
│   └── hud.ts                   # three.js overlay for score/time
├── assets/                      # GLTF models
│   ├── robot/
│   │   └── box_v1.glb
│   ├── piece/
│   │   └── cube.glb
│   └── field/
│       └── flat_carpet.glb
└── vite.config.ts
```

### Worker protocol

Sim worker receives two message types and emits one:

```ts
type SimIn =
  | { type: "scene-init"; bytes: ArrayBuffer } // SceneDescription (postcard)
  | { type: "snapshot"; bytes: ArrayBuffer }; // Snapshot (postcard)

type SimOut = { type: "ready" }; // after initial GLTF loads
```

Opened via `MessageChannel` at session init. `port1` goes to the inner
worker (the engine serializes + posts directly); `port2` stays with the
sim worker. Inner never relays through outer.

### three.js on OffscreenCanvas

Main thread creates a `<canvas>`, calls `transferControlToOffscreen()`,
posts the handle to the sim worker at spawn time. From there on, the
worker owns rendering completely. Main thread stays free.

### Entity cache

GLTFs load lazily on first `scene-init`. Loader uses
`GLTFLoader` from three.js. Cache keyed by catalog name:

```ts
class EntityCache {
  async get(name: string): Promise<THREE.Object3D> {
    const cached = this.cache.get(name);
    if (cached) return cached.clone(); // skeleton animations need per-instance clone
    const gltf = await this.loader.loadAsync(`assets/${name}.glb`);
    this.cache.set(name, gltf.scene);
    return gltf.scene.clone();
  }
}
```

Missing GLTF → log a warning, render a magenta cube (box primitive). The
lesson should still load; "cube is magenta" is a visible but non-fatal
error.

## End-to-end wiring

```
Lesson loads
  → session.start({ level: "empty-field", simTime: "wall", visualizer: "three" })
  → engine calls levels::empty_field::build() → Level
  → engine creates World + inserts chassis body
  → outer worker creates MessageChannel, spawns sim-worker, transfers OffscreenCanvas
  → outer sends scene-init to sim worker (postcard bytes of Level.scene_description)
  → sim worker loads GLTFs, builds Scene, posts "ready"
  → outer resolves prefetch-done promise
  → user clicks Run
  → inner starts Java; Java calls Timer.getFPGATimestamp()
  → Java writes motor output via HAL intrinsic → wpilib_sim chassis velocity target
  → at next advance() call: engine steps World N substeps
  → engine encodes Snapshot, sends to sim worker via port
  → sim worker decodes, updates chassis Object3D transform
  → next animation frame: three.js renders
```

## Phase 3 verification

Browser-mode integration test in a new file
`web/tests/sim-foundations.test.ts`:

```ts
it("runs empty-field level and chassis translates when motor set", async () => {
  const { session, snapshots } = await createTestSession({
    level: "empty-field",
    simTime: "fast-forward",
    captureSnapshots: true,
  });
  await session.run({
    files: { "Main.java": MOTOR_SET_PROGRAM },
    activeFile: "Main.java",
  });
  const last = snapshots[snapshots.length - 1];
  expect(last.entities[0].position[0]).toBeGreaterThan(0.5); // moved
});
```

`captureSnapshots: true` is a test-only mode: outer worker tees snapshot
bytes to a test callback in addition to forwarding to the sim worker.

Native tests in `crates/wpilib_sim/tests/`:

- `world_boot.rs` — construct World, step 1000 times, assert no NaN
  positions.
- `empty_field_level.rs` — load empty_field, apply 5 N forward force to
  chassis, step for 1 virtual second, assert position change ≈ expected
  from F=ma.
- `snapshot_roundtrip.rs` — serialize + deserialize a Snapshot, assert
  byte-for-byte reproduction across runs.

## Scope explicitly OUT

- **Wheels.** Chassis translates as if propelled by a direct force. Phase
  4 replaces this with proper wheels.
- **Multiple entities.** One chassis + one field. Pickups in phase 6.
- **Camera control.** Fixed overhead camera. Student-driven camera in a
  later phase.
- **HUD.** Match timer + score are empty in phase 3; wired in phase 7.
- **Input sources.** Inputs come from a hardcoded controller inside the
  engine for now ("apply 5 N forward"); real input routing in phase 10.
- **Game physics.** No gravity on game pieces, no collisions with field,
  no scoring.

## Open questions for this phase

1. **rapier3d ccd**. Keep continuous collision detection on? Good for
   small-thin-object collisions (plates, hatch panels); costs ~15% of
   step time. For v1 chassis-on-plane, unnecessary. Leave off; enable
   per-entity when pieces arrive.
2. **Physics in main thread vs sim worker vs inner worker.** Current
   plan puts it in the **inner worker** (engine linked into ristretto's
   wasm) so HAL intrinsics have zero-copy access to sim state, and sim
   worker just renders. Alternative: put the engine in the sim worker,
   stream state through MessageChannel. That doubles the state traffic
   and makes HAL intrinsics do cross-worker reads. **Commit to engine-
   in-inner.** The three-way split was a non-starter.

## Critical files

- `Cargo.toml` — add `rapier3d` dep to `wpilib_sim`
- `crates/wpilib_sim/src/{world,chassis,entities,sim}.rs`
- `crates/wpilib_sim/src/proto/{scene,snapshot}.rs`
- `crates/wpilib_sim/src/levels/empty_field.rs`
- `crates/runtime/wit/runtime.wit` — `publish` call already there from
  phase 2; nothing new
- `crates/ristretto_wpilib_bridge/src/overrides/motor.rs` — placeholder
  `HAL.setPWMSpeed` that writes to the sim's chassis force input
- `packages/sim-three/*` — new package
- `packages/execution/src/session.ts` — spawn sim worker when
  `visualizer === "three"`; wire MessageChannel + OffscreenCanvas
- `web/tests/sim-foundations.test.ts` — new
