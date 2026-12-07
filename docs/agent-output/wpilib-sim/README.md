# WPILib sim — plan series

Long-form roadmap for simulating FRC-style WPILib robots in-browser without
network dependencies, unchanged WPILib Java bytecode, deterministic replay,
and physics good enough that wheels actually scrub when you turn.

The master context, architectural decisions, and open questions live in
`00-overview.md`. Each numbered phase is its own file — scope, package
layout, verification. Later phases get written when their turn approaches
so the plan doesn't rot before we reach it.

## Order + status

Phases that depend on earlier phases are marked. Where a phase has a plan
file, it's linked; where it's still TBD, no file exists yet.

| #   | Phase                                                                 | Deps | Status  | Plan                                                           |
| --- | --------------------------------------------------------------------- | ---- | ------- | -------------------------------------------------------------- |
| 0   | Overview, principles, open decisions                                  | —    | written | [00-overview.md](00-overview.md)                               |
| 1   | Submodule allwpilib + HAL bridge scaffold                             | 0    | written | [01-scaffold-and-hal-bridge.md](01-scaffold-and-hal-bridge.md) |
| 2   | Virtual time: deterministic sim clock                                 | 1    | written | [02-virtual-time.md](02-virtual-time.md)                       |
| 3   | Sim engine foundations (rapier3d, world, snapshots, renderer stub)    | 2    | written | [03-sim-engine-foundations.md](03-sim-engine-foundations.md)   |
| 4   | **Wheel friction model (slip-based, weight transfer, carpet)**        | 3    | written | [04-wheel-friction-model.md](04-wheel-friction-model.md)       |
| 5   | Drivetrains (tank / mecanum / swerve over the wheel model)            | 4    | written | [05-drivetrains.md](05-drivetrains.md)                         |
| 6   | **Hardware mapping (`hardware.json` + CodeSim settings panel)**       | 1, 5 | written | [06-hardware-mapping.md](06-hardware-mapping.md)               |
| 7   | End-effector + grab/release constraint                                | 6    | tbd     | —                                                              |
| 8   | Scoring zones + match timer + HUD                                     | 7    | tbd     | —                                                              |
| 9   | Replay recorder + headless grader                                     | 2, 8 | tbd     | —                                                              |
| 10  | Rust-coded levels (`drive-to-location`, `place-piece-at-location`, …) | 8    | tbd     | —                                                              |
| 11  | Input sources (editor panel, WASD, gamepad popout)                    | 3, 6 | tbd     | —                                                              |
| 12  | VFS preopens for `/deploy` + `/logs` (incl. DataLog later)            | 1    | tbd     | —                                                              |
| 13+ | Vendor libs (REVLib, Phoenix 6, PathPlanner) — one dependency each    | 6    | tbd     | —                                                              |

## Directional commitments

These aren't up for debate without an explicit re-think — the rest of the
plan assumes them:

- **WPILib Java bytecode unchanged.** We ship upstream `wpilibj.jar` +
  `wpimath.jar` + `wpiutil.jar` + `hal.jar` byte-for-byte. Students see the
  real API source. Our work is below the native boundary.
- **JNI-shaped Rust implementations.** Not ristretto-intrinsic-shaped. Each
  native lives as `extern "C" fn Java_edu_wpi_first_hal_*` so the surface
  matches real wpilibJNI. A thin bridge inside ristretto translates between
  the intrinsic signature and this ABI. See phase 1.
- **Virtual time, not wall-clock, for anything graded or replayable.** Java's
  robot loop drives sim ticks; Thread.sleep does not pass real time. See
  phase 2.
- **Deterministic physics.** rapier3d-rs with f64 and seeded RNG. Replay must
  reproduce pixel-for-pixel on any supported browser. See phase 3.
- **Real wheel friction.** Slip-based tire force (Pacejka-ish), per-wheel
  load transfer, surface-specific coefficients. Not Coulomb-only. Users have
  explicitly asked for "the realer the better." See phase 4.
- **Rendering is three.js; physics is Rust.** The sim worker compiles Rust
  physics + state to wasm (~2 MB) and uses three.js for the scene. Bevy
  rejected: ~20 MB wasm + build pipeline; not worth it for a learning-tool
  rendering layer.
- **Bundle is opt-in.** No sim-worker spawn unless the user opens the
  visualizer. Headless runs do not pay the visualizer load cost.
- **Levels are Rust, not JSON.** Each lesson's scenario is a Rust module
  under `crates/wpilib_sim/src/levels/`. It defines field geometry, piece
  spawns, scoring zones, and the win condition as code — tested with
  `cargo test`, shares types with the engine, no schema drift. Lesson
  designers (not students) author levels. Students never touch the level
  Rust; they only touch their Java.
- **Hardware identity is `hardware.json`.** Every "CAN ID 13 is the
  left-back drive motor" mapping lives in a single VFS file at
  `/deploy/hardware.json`. The sim reads it at level init; HAL
  intrinsics consult it when Java calls `new TalonFX(13)`. Students'
  Java either hardcodes IDs that match (common FRC pattern) or reads
  the JSON via an optional helper. The CodeSim variant surfaces the
  mapping in a sidebar panel with diagnostics for mismatches. See
  phase 6.
- **Two editor variants, deliberately.** `CodeRunner` is the lean
  Java variant — no sim worker, no WPILib deps, no hardware panel.
  `CodeSim` is the full robot UI — 3D viewport, inputs, hardware
  panel, match timer, replay (later). Shared infrastructure
  (Session, VFS, worker protocol, dependency window) lives in
  `@week0/execution` + `@week0/dependencies`.

## Why a series, not one doc

Each phase is 1–2 weeks of focused work with a clear deliverable. One
monolithic plan document would be stale before it's half-written and would
hide trade-offs behind ordering. Per-phase docs mean the first one has to
land before the next is finalized; we discover problems in step order,
not all-at-once.

Capstone target: an "endofector" lesson where a student writes `Drivetrain.java`,
`Arm.java`, and `Claw.java`, drives a simulated robot onto a cube, lifts it,
and places it in a scoring zone — with deterministic replay they can scrub
through to see where their auto failed. Phases 1–7 land the capstone;
phases 8–11 turn it into a course.
