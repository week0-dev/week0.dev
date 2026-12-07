# Phase 0 — Overview, architecture, open decisions

## Context

The platform teaches FRC-style Java robotics. Today it compiles Java in-
browser via teavm, runs it under ristretto, and streams stdout to a
terminal. That's a reading loop; students write code but never _drive_ a
robot.

The target is: a student writes `TeleOp.java` using real `edu.wpi.first.*`
classes, clicks Run, and sees a simulated robot on a canvas that responds
to their inputs. By the end of the endofector course they've written
`Drivetrain.java`, `Arm.java`, and `Claw.java` and can drive the robot to
a cube, pick it up, and place it in a scoring zone — with deterministic
replay they can scrub to debug.

Nothing about the student-facing Java changes from how it would look on a
real RoboRIO. What changes is what's beneath `native` methods.

## Architecture

Six processes, each with a clear job:

```
Main thread (editor UI)
├─ outer worker            (byte caches, compiled Modules, session lifecycle)
│   ├─ inner worker        (ristretto + student's Java program)
│   │     └─ HAL intrinsics → wpilib_sim shared state
│   └─ sim worker          (opt-in; ~2 MB on first open)
│         ├─ wasm: Rust sim engine (rapier3d physics + level + state machine)
│         └─ JS: three.js renderer, OffscreenCanvas
├─ input sources           (editor sliders, WASD overlay) — BroadcastChannel
└─ /gamepad popout         (optional separate window) — BroadcastChannel
```

### Data flow

Java → sim (fast, 50 Hz typical):

```
Java motor.set(0.5)
  → Rust intrinsic Java_edu_wpi_first_hal_HAL_setPWMSpeed
  → writes to wpilib_sim state in the inner worker
  → at end of tick: postcard-encode state delta
  → host::sim_publish(bytes) — jco marshals wasm linear mem → JS
  → MessagePort (opened at session init) → sim worker
  → sim worker decodes, advances physics, updates three.js transforms
```

Inputs → Java (per-read):

```
Gamepad/WASD/slider → BroadcastChannel("lr:inputs")
  → outer worker caches latest
  → mirror into inner worker (SAB when COOP/COEP is set; postMessage for v1)
  → HAL intrinsic Java_*.Joystick.getRawAxis reads from inner's mirror
```

Levels (Rust → three.js, one-shot):

```
Lesson selects a level
  → engine calls levels::drive_to_location::build() → Level struct
  → engine serializes scene_description via postcard — a list of entity
    instances by catalog name + transform
  → scene-init message to sim worker
  → three.js loads each referenced GLTF (lazy, cached), places instances
  → subsequent snapshots only stream dynamic transforms + score
```

### Why those exact processes

- **Inner worker separate from outer** — `innerWorker.terminate()` kills a
  runaway Java program without evicting the outer's warm byte caches.
  Already shipped; stop-and-rerun is cheap.
- **Sim worker separate from inner** — physics and rendering must not
  block the Java event loop. Rendering on `OffscreenCanvas` from a worker
  keeps the main thread free for UI.
- **Gamepad as its own window** — optional, movable to a second monitor,
  independent lifecycle. One input source among several.
- **Input sources as peers** — editor sliders, WASD, gamepad all publish
  to the same BroadcastChannel. From the inner's perspective there's one
  "DriverStation" state regardless of where values came from.

## The native boundary

WPILib Java calls `System.loadLibrary("wpilibJNI")` → then uses `native`
methods. Ristretto on wasm32-wasip2 refuses `dlopen` (see
`ristretto_intrinsics/src/native_library.rs:127-132`), so we can't ship
a real `.so` or wasm side-module. Three paths out of this:

1. Fork ristretto to accept a linked wasm-side symbol table. ~2–3 kLOC of
   ristretto changes plus a JNIEnv shim; supports real JNI ABI code.
2. Keep ristretto's intrinsic registration, but let the authors write
   native methods as `extern "C" fn Java_*` and wrap them with a bridge
   macro that builds a fake JNIEnv and marshals ristretto `Parameters`
   to jvalue arrays.
3. Just use ristretto-intrinsic signatures directly. Fastest; least
   portable.

**We commit to (2).** It keeps our Rust implementations ABI-compatible
with real wpilibJNI — anyone could compile the same Rust against the
real JNI headers and it would work in a real JVM — without the
ristretto fork tax. If real wasm-C++ JNI ever becomes valuable (unlikely
for a learning platform, possible for a richer sim), path (1) is the
migration target.

## Determinism

Three ingredients, all required for replay and grading:

1. **Virtual time**, not wall clock. Java's robot loop calls
   `host::sim_tick(target_time)`; the sim advances to that time; Java
   resumes. `Thread.sleep(ms)` under sim mode is `host::sim_tick(now + ms)` +
   a cooperative yield so `System.currentTimeMillis()` returns the virtual
   time, not wall-clock. Full design in phase 2.
2. **Seeded RNG everywhere.** rapier3d (deterministic by construction if
   we stay in `f64` mode), piece spawn jitter (seeded), AI defenders (if
   they exist). The seed is part of the level + run config.
3. **Fixed step size.** Physics advances in exact `1/240 s` substeps; Java
   calls are quantized to those steps. Monitor refresh rate does not
   affect physics outcomes.

Testable invariant: `cargo test --crate wpilib_sim --test replay_determinism`
replays a recorded match from a fixed seed, asserts the final state is
byte-identical.

## Physics realism

Wheels are the heart of a robot sim. **Pacejka-style slip-based tire
forces, not Coulomb friction.** For each wheel every tick:

- Compute slip ratio (`κ = (wheel_speed − ground_speed) / ground_speed`)
  and slip angle (`α = atan2(lateral_velocity, longitudinal_velocity)`).
- Compute normal load including weight transfer (longitudinal/lateral
  acceleration shifts load between front/rear and left/right).
- Tire force vector from load + slip, bounded by a friction circle so
  combined cornering + braking slips cleanly.
- Apply at the contact point; integrate chassis dynamics.

Why this matters pedagogically: FRC drive subsystems have specific feel
(skid-steer scrubs, mecanum crabs weirdly, swerve drives like a
helicopter-car). A Coulomb-friction sim lies about all of that. Students
learn tuning that doesn't transfer. Full plan in phase 4.

## Levels

Each lesson's scenario is a Rust module under
`crates/wpilib_sim/src/levels/`. A level registers its `build() -> Level`
constructor in a slice and the engine looks it up by id when the lesson
starts.

```rust
// crates/wpilib_sim/src/levels/drive_to_location.rs
pub fn build() -> Level {
    Level {
        id: "drive-to-location",
        duration_s: 60.0,
        field: Field::flat(16.0, 8.0, Surface::FrcCarpet),
        pieces: vec![],
        zones: vec![Zone::target(
            "goal",
            Transform::at(8.0, 0.0, 4.0),
            ZoneShape::Box(1.0, 0.1, 1.0),
        )],
        robot: RobotSpec::DifferentialDrive {
            chassis: ChassisSpec::wcp_6in_wheels(),
            // ...
        },
        win: WinCondition::RobotInZone {
            zone: "goal",
            min_duration_s: 2.0,
        },
        scene_description: SceneDescription::from_field_and_zones(/*...*/),
    }
}
```

Two load-bearing properties:

- **`SceneDescription` is a data field of `Level`**, filled in by the
  level builder (often auto-derived from `field` + `zones` + `robot`).
  It's a list of **entity instances** — each a `(catalog_name,
transform, maybe_color_override)` triple. Entities are defined in a
  shared catalog (`crates/wpilib_sim/src/entities.rs`): each entry
  pairs a GLTF path with a physics collider (box / cylinder / convex
  hull / trimesh). three.js loads GLTFs on first reference, caches
  them for the session.
- **Levels are `cargo test`-able.** `#[test] fn drive_to_location_wins()`
  constructs the level, runs a scripted controller for 10 virtual
  seconds, asserts the win condition fires. This is the lesson's
  reference solution; the student's job is to write Java that produces
  the same outcome.

### Hardware identity

Every hardware ID (CAN, PWM, DIO, analog port) is **declared in
`/deploy/hardware.json`**, not the Rust level definition. The sim
reads it at level init, builds a `HardwareMap`, and each HAL
intrinsic consults it: "Java just called `HAL.initializePWM(13)` —
what role does port 13 play in the active level?" Full schema +
settings-panel UI in phase 6. Earlier phases (1 and 5) wire HAL
natives to consult `HardwareMap` as they're implemented — don't need
to retrofit later.

Why this matters pedagogically: real FRC teams converge on a single
hardware-config file so that `Constants.java` isn't scattered across
every subsystem. We teach the pattern from day one. Also lets lesson
designers vary hardware per lesson (same Java code, different field
or motor set) without recompiling.

### Entity catalog

```rust
// crates/wpilib_sim/src/entities.rs
pub enum Entity {
    // Robots: physics body + GLTF with named bones for moving parts
    //   (arm_shoulder, arm_elbow, claw_left, claw_right, drive_wheel_fl, …)
    Robot(RobotVariant),         // "robot/box_v1", "robot/kitbot", …

    // Field pieces: the player interacts with these
    Piece(PieceVariant),         // "piece/cube", "piece/cone", "piece/note"

    // Static field geometry
    Field(FieldVariant),         // "field/flat_carpet", "field/reefscape"
    Obstacle(ObstacleVariant),   // "obstacle/wall", "obstacle/stage_pillar"

    // Interactive but non-physical
    Zone(ZoneShape),             // wireframe-only; no collider
}

impl Entity {
    pub fn asset_path(&self) -> &'static str { /* "assets/robot/box_v1.glb" etc */ }
    pub fn collider(&self) -> ColliderSpec { /* generated from CAD or hand-spec */ }
}
```

GLTFs live under `packages/sim-three/assets/`. Collider specs are
hand-authored or derived from the GLTF's named collision mesh
(convention: a mesh child named `_collider` opts into trimesh
collision; everything else is visual-only).

Initial level set (one per course phase):

| Level id                  | Course       | Win condition                                           |
| ------------------------- | ------------ | ------------------------------------------------------- |
| `drive-to-location`       | drive-course | Robot stays in goal zone ≥ 2 s                          |
| `drive-through-gate`      | drive-course | Robot enters zone A, then zone B, within 20 s           |
| `pickup-piece`            | endofector   | Robot picks up cube and holds for 1 s                   |
| `place-piece-at-location` | endofector   | Robot places cube in scoring zone and clears 0.5 m away |
| `score-two-pieces`        | endofector   | Student collects+scores two cubes in 60 s               |

More get added per-lesson as the courses expand.

## Open decisions still worth settling

**Virtual time semantics for `Timer.getFPGATimestamp()`** — exactly
mirrors real FRC (microseconds since VM start). Under sim mode: returns
virtual time in microseconds. Matches the real behavior for lesson
purposes. Settled; noted here for traceability.

**Sim worker visualizer visibility** — "collapse / expand" in the main
UI vs. "pop into its own window." I think both: default collapsed panel,
button to pop out to an independent window (OffscreenCanvas transfer
works across windows). Not blocking any earlier phase.

**Rapier3d-rs vs rapier3d-js (JS compat bindings)** — compile Rust
rapier into our sim-engine wasm, don't use the JS bindings. One wasm
module, shared types with the engine, deterministic without the JS
bridge in the hot path. Settled; detailed in phase 3.

**Surface types.** v1 ships `Surface::FrcCarpet` (anisotropic carpet
coefficients) and `Surface::SmoothFloor` (polished concrete). Later:
`Surface::Wood`, `Surface::Rubber`. Per-tile surface overrides if a
field has mixed surfaces.

**Student access to sim state.** Hard no. Students query sensors, not the
sim. Prevents "cheating" by reading piece-is-held directly instead of
using a limit switch; keeps the lesson honest. The dev profiler UI
exposes raw state for debugging; lesson mode locks it.

**Sim worker as a shared singleton or per-session?** Per-session. One
sim worker per `createSession` call, lifetime tied to the session. When
the user switches lessons, old sim worker is terminated; new one spawns.

## Package layout (preview)

```
packages/sim-three/               # three.js renderer + scene registry
├── src/
│   ├── main.ts                   # worker entry; MessagePort wiring
│   ├── scene.ts                  # SceneDescription → three.js Scene
│   ├── primitives.ts             # named-primitive registry
│   ├── proto.ts                  # mirror of wpilib_sim::proto (postcard-ts equivalent)
│   └── hud.ts                    # score, match timer, phase banner
└── pkg/wpilib_sim_wasm.*         # built wasm engine (from crates/wpilib_sim)

packages/execution/               # (existing)
└── src/worker.ts                 # outer; grows a `visualizer: "off" | "three"` session option

crates/
├── wpilib_hal/                   # JNI-shaped extern "C" fn Java_*
├── wpilib_sim/                   # physics + state machine + levels
│   ├── src/
│   │   ├── lib.rs
│   │   ├── world.rs              # rapier3d setup
│   │   ├── wheel.rs              # slip-based tire model (phase 4)
│   │   ├── drivetrain/
│   │   │   ├── tank.rs           # (phase 5)
│   │   │   ├── mecanum.rs
│   │   │   └── swerve.rs
│   │   ├── grab.rs               # end-effector constraint (phase 6)
│   │   ├── score.rs              # zones + match state (phase 7)
│   │   ├── levels/
│   │   │   ├── drive_to_location.rs
│   │   │   ├── place_piece_at_location.rs
│   │   │   └── mod.rs            # level registry
│   │   ├── proto.rs              # Snapshot, SceneDescription, scene-init
│   │   └── sim.rs                # tick driver + snapshot encoding
│   ├── Cargo.toml                # crate-type = ["cdylib"] for wasm; "rlib" for native tests
│   └── tests/
│       ├── replay_determinism.rs
│       └── levels/
│           └── drive_to_location.rs
├── ristretto_wpilib_bridge/      # intrinsic adapters + JNIEnv shim
└── vendor/allwpilib               # submodule (shallow); reference-only
```

## Verification baseline

Each phase has its own verification section. Three cross-phase invariants
we must never drop:

1. **The three existing browser-mode integration tests (pipeline,
   session-reuse, bench) still pass.** Nothing we add should regress the
   pure-run pipeline.
2. **The unit tests for `@week0/execution/classify` + `timings`
   still pass.** Error classification and timing hooks are depended on
   by the editor UI.
3. **`cargo test --workspace --exclude profile`** stays green. Including
   the new `wpilib_sim` crate's `cargo test` once it exists.

## What this plan deliberately does not include

- **Vendor libs** (CTRE Phoenix, REVLib, PathPlanner). Out of scope for
  v1. The architecture doesn't preclude them — just more HAL-shaped
  work; each is 100–300 natives.
- **Networking features.** Real NetworkTables as a server, DriverStation
  comms, FMS protocol. We stub NetworkTables as in-memory for v1 if
  lessons ever need it.
- **Cameras.** `cscore` + vision pipeline. Stub to no-op; revisit when a
  lesson actually asks.
- **Multi-robot matches.** One robot per level. Scripted "NPC" robots as
  deterministic playback is a later-phase feature.
- **In-browser level editing.** Levels are Rust code. Lesson designers
  edit `.rs` files, recompile, reload. A GUI editor could come later but
  isn't blocking any lesson authoring.

## Next

Phase 1 adds the allwpilib submodule, creates the three empty crate
scaffolds (`wpilib_hal`, `wpilib_sim`, `ristretto_wpilib_bridge`),
writes the JNIEnv shim + bridge macro, and proves it end-to-end by
implementing `Timer.getFPGATimestamp()` — the smallest native WPILib
exposes — and reading it from Java. Full plan in `01-scaffold-and-hal-bridge.md`.
