# Phase 6 — Hardware mapping (`hardware.json` + settings panel)

## Context

Up through phase 5, each level's Rust definition hand-wires "wheel 0 is
CAN ID 1, wheel 1 is CAN ID 2, …" directly in the `RobotSpec`. That
works for three canned reference levels but scales badly:

- Students inevitably change `new TalonFX(1)` to `new TalonFX(3)` in
  their code and the sim has no way to know what role CAN 3 plays.
- Lesson designers can't vary hardware per lesson without recompiling.
- There's no shared source of truth between the sim and the student's
  Java code; a `Constants.java` and a `RobotSpec` can silently diverge.
- Real FRC teams converge on a JSON-driven hardware config file anyway.
  Matching that convention makes the simulation transfer back to
  real-hardware work students will do later.

**Decision: `hardware.json` is the single source of truth for hardware
identity.** The sim reads it at level init; the settings panel displays
and (optionally) edits it; student Java reads it through a small
helper (or copies IDs by hand into `Constants.java` — either way the
JSON remains canonical).

This phase introduces the schema, the sim-side loader, and the CodeSim
settings panel. Phase 5's three reference drivetrains get retroactively
migrated to use it.

> **Note**: there's already a `packages/hardware/` package in the repo
> and `docs/agent-output/hardware-plan/`. This phase assumes we're
> extending whatever lives there, not starting fresh. First step of the
> phase is reading those and reconciling.

## Schema

Lives at `/deploy/hardware.json` in the student's project VFS.
Mounted into the WASI preopen alongside any other `/deploy/*` files.

```jsonc
{
  "robot": {
    "name": "box_tank_v1",
    "entity": "robot/box_tank", // key in the entity catalog
  },
  "motors": [
    {
      "id": 1, // CAN ID (or PWM port if interface=PWM)
      "interface": "CAN", // "CAN" | "PWM"
      "role": "drive_left_front",
      "type": "KrakenX60", // key in the motor catalog
      "gearRatio": 6.75,
      "inverted": false,
      "controller": "TalonFX", // the Java class students use
    },
    {
      "id": 2,
      "interface": "CAN",
      "role": "drive_left_back",
      "type": "KrakenX60",
      "gearRatio": 6.75,
      "inverted": false,
      "controller": "TalonFX",
    },
    // …
  ],
  "sensors": [
    {
      "id": 0, // DIO channel for quad encoder A
      "interface": "DIO",
      "channelB": 1, // DIO channel for quad encoder B
      "role": "drive_left_encoder",
      "type": "QuadratureEncoder",
      "cpr": 2048,
      "distancePerPulse": 0.000479, // metres per count
    },
    {
      "id": 20,
      "interface": "CAN",
      "role": "pigeon_gyro",
      "type": "Pigeon2",
    },
  ],
  "pneumatics": [
    {
      "module": 1,
      "interface": "CAN",
      "role": "intake_claw",
      "forwardChannel": 0,
      "reverseChannel": 1,
      "type": "DoubleSolenoid",
    },
  ],
  "joysticks": [
    { "port": 0, "role": "driver" },
    { "port": 1, "role": "operator" },
  ],
}
```

### Roles

A **role** is a string the sim engine understands. `wpilib_sim` publishes
a static enum of roles the current level supports:

```rust
// crates/wpilib_sim/src/levels/drive_square_tank.rs
pub const ROLES: &[Role] = &[
    Role::Motor("drive_left_front"),
    Role::Motor("drive_left_back"),
    Role::Motor("drive_right_front"),
    Role::Motor("drive_right_back"),
    Role::Sensor("drive_left_encoder"),
    Role::Sensor("drive_right_encoder"),
    Role::Sensor("pigeon_gyro"),
    Role::Joystick("driver"),
];
```

Hardware entries without a matching role in the active level go into a
"detached" state — the student can still command them from Java, the
sim creates a dummy state object, but the physics ignores them. Emits
a diagnostic (yellow underline in the hardware panel).

Hardware entries with unknown roles (typo, new role the sim doesn't
support yet) fail loudly at level load.

## Loader

On level init, the sim engine:

1. Reads `/deploy/hardware.json` from the VFS (if present).
2. Validates against the level's `ROLES` slice.
3. Builds a `HardwareMap`: `id → (role, physics_handle)`.
4. Exposes queries to the HAL intrinsics: "given CAN ID 1, what sim
   actuator does it drive?"

```rust
pub struct HardwareMap {
    motors_by_id: HashMap<MotorKey, MotorRef>,
    sensors_by_id: HashMap<SensorKey, SensorRef>,
    pneumatics_by_id: HashMap<PneumaticKey, PneumaticRef>,
    joysticks_by_port: HashMap<u8, JoystickRef>,
}

#[derive(Hash, Eq, PartialEq)]
pub enum MotorKey {
    Can(u8),
    Pwm(u8),
}
```

HAL intrinsics look up via `MotorKey::Can(13)` → `MotorRef { wheel_index: 2, inverted: false, gear_ratio: 6.75 }`. Same pattern for
sensors and pneumatics.

If `hardware.json` is missing, the sim falls back to the level's
default (phase 5's hand-mapping). Lets intro lessons where students
don't learn hardware config yet still work.

## Settings panel

Lives in the **CodeSim** variant sidebar (NOT the lean `CodeRunner`
variant — hardware mapping is a sim-only concern).

```
┌─ Hardware ─────────────────────────────────────┐
│ Robot:  box_tank_v1              [docs]        │
│                                                │
│ Motors                                         │
│  ✓ CAN  1  drive_left_front   KrakenX60        │
│  ✓ CAN  2  drive_left_back    KrakenX60        │
│  ✓ CAN  3  drive_right_front  KrakenX60        │
│  ✓ CAN  4  drive_right_back   KrakenX60        │
│  !  CAN  7  ???               (unused — add role)│
│                                                │
│ Sensors                                        │
│  ✓ DIO  0  drive_left_encoder (CPR 2048)       │
│  ✓ CAN  20 pigeon_gyro        Pigeon2          │
│                                                │
│ Joysticks                                      │
│  ✓ Port 0  driver                              │
│                                                │
│ [ Edit hardware.json ]                         │
└────────────────────────────────────────────────┘
```

**Editability depends on lesson mode:**

- **Locked lessons** (most intro lessons): hardware.json is readonly;
  edit button disabled. Lesson ships a fixed mapping; student focuses
  on Java.
- **Open lessons** (sandbox, capstone): edit button opens the JSON in a
  tab. Student can remap IDs, change motor types, add/remove motors.
  Sim restarts on save.

For v1 of the panel: readonly listing with role diagnostics. Edit
button is a stub that opens `/deploy/hardware.json` in the main editor
tab group — students edit raw JSON. A proper structured editor comes
later.

### Diagnostics the panel surfaces

- `?` icon next to an ID the level has a role slot for but hardware.json
  doesn't fill: "the drive_right_back motor isn't configured; sim will
  use defaults." Clickable to auto-add.
- `!` icon next to an ID hardware.json defines but the level has no
  role for: "CAN 7 (???) will be a detached motor." Clickable to
  remove or re-role.
- Red text + run-disabled banner if two entries share the same (id,
  interface) pair.

## Java side

Two patterns, both acceptable:

**(a) Constants.java (common FRC)** — student writes:

```java
public final class Constants {
  public static final int DRIVE_LF = 1;
  public static final int DRIVE_LB = 2;
  // …
}
```

They copy the IDs from the hardware panel. Mismatch between
`Constants.java` and `hardware.json` → sim's diagnostic warning when
`new TalonFX(unlisted_id)` fires. Most lessons use this pattern.

**(b) HardwareConfig helper (optional, lesson-provided)** — a
`learnrobotics.HardwareConfig` class we ship in a bundle:

```java
var map = HardwareConfig.load();           // parses /deploy/hardware.json
var leftFront = new TalonFX(map.canId("drive_left_front"));
```

Advanced / optional. Lessons that want to teach config-driven coding
include the helper; most don't. Adds an entry to
`@week0/dependencies` catalog: `LEARNROBOTICS_HARDWARE_HELPER`.

## Impact on earlier phases

- **Phase 1** (HAL bridge): native methods like `HAL.initializePWM(channel)`
  gain a `HardwareMap` consult — if the channel maps to a role in the
  current level, bind the handle to the sim actuator; else create a
  detached handle.
- **Phase 5** (drivetrains): the level's `RobotSpec` now exposes a
  `ROLES` slice and lets `HardwareMap` fill in actual IDs rather than
  being hand-coded. Reference levels (`drive_square_tank`, etc.) ship
  a default `hardware.json` alongside their reference `Drivetrain.java`.
- **Later phases** (end-effector, scoring): levels that add arms/claws
  add new roles (`arm_shoulder_motor`, `claw_solenoid`, `piece_held_switch`).

I'll drop a note in the README that phases 1 and 5 pick up these
hooks as they're implemented — the plan docs themselves don't need
rewriting, just the executing agent needs to know.

## Verification

Native:

- `crates/wpilib_sim/tests/hardware_map.rs` — load a valid
  hardware.json, assert `HardwareMap.motor_ref(Can(1))` returns the
  expected `MotorRef`.
- Schema fuzz test: throw malformed JSON, expect clear error messages,
  not panics.
- Role validation test: hardware.json references `drive_foo_bar`; the
  active level doesn't have that role; level load returns an error
  with the offending role + available roles listed.

Browser:

- `web/tests/hardware-mapping.test.ts` — start a CodeSim session with
  the tank level, load a `/deploy/hardware.json` with CAN 1-4 → drive
  motors, run `drive_square_tank.java`, assert the robot moves the
  same distance as phase 5's hand-mapped baseline.
- Same test with CAN IDs shuffled (7, 8, 9, 10) → same result, because
  hardware.json is the source of truth not the hand-mapping.

## Scope explicitly OUT

- **Structured editor** for `hardware.json` (dropdowns for motor type,
  role autocomplete, etc). v1 is raw JSON in a tab. Structured editor
  as a follow-up.
- **Vendor-specific config fields** beyond type + gearRatio. CTRE
  Phoenix 6's full config surface is dozens of fields (slot gains,
  current limits, status frame rates). Each needed one gets a schema
  addition; v1 doesn't try to cover the full surface.
- **CAN bus simulation** (frame rates, bus utilization warnings).
  Lesson-specific; add if a lesson wants to teach CAN tuning.
- **Runtime hardware re-mapping** — can student code live-reconfigure
  CAN IDs? No. Change requires save + re-run.

## Critical files

- `packages/hardware/src/schema.ts` — hardware.json type definitions
  (extend whatever's there; don't replace until we've read it)
- `packages/hardware/src/parse.ts` — loader + validator, shared between
  JS editor + Rust sim (Rust re-derives via `serde_json`)
- `crates/wpilib_sim/src/hardware/mod.rs` — `HardwareMap`, `Role`
- `crates/wpilib_sim/src/hardware/roles.rs` — the role enum (grows
  per-phase as new subsystems are added)
- `crates/wpilib_sim/src/levels/*.rs` — each level declares its `ROLES`
  slice + a default hardware.json
- `crates/wpilib_hal/src/pwm.rs`, `src/dio.rs`, `src/encoder.rs`,
  `src/can.rs` — each native method's first act becomes "consult
  HardwareMap"
- `packages/editor/src/Variants/CodeSim/HardwarePanel.tsx` — the
  sidebar component
- `packages/editor/src/Variants/CodeSim/code-sim-store.tsx` — new;
  holds the parsed hardware map as a signal, re-parses on
  `/deploy/hardware.json` write
- `content/units/*/_shared/deploy/hardware.json` — default hardware
  files for each reference level

## Open questions

1. **Where does `hardware.json` physically live in the VFS?**
   `/deploy/hardware.json` matches real FRC deploy conventions
   (`src/main/deploy/`). Settled.
2. **If both `Constants.java` and `hardware.json` exist, do we lint
   for drift?** Nice-to-have. Static analysis of
   `int DRIVE_LF = 1;` vs the JSON. Skip for v1; add if a lesson
   wants it.
3. **Default hardware.json per level** — ship under the level's
   content folder or inline in the level's Rust? **Inline in Rust**,
   emitted into the VFS on level load if no student-authored file
   exists. Keeps the level self-contained and testable from
   `cargo test` without filesystem fixtures.
