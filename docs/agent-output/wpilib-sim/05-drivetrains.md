# Phase 5 — Drivetrains

## Context

Phase 4 built the per-wheel physics. Each wheel can be commanded with a
motor voltage and reports back slip, normal load, and ground force.
Phase 5 composes wheels into three standard FRC drivetrains — tank
(differential drive), mecanum, and swerve — and wires them to WPILib's
Java API so student code in `Drivetrain.java` works unchanged.

End deliverable: three example levels, one per drivetrain, each with a
Java reference `Drivetrain.java` that drives in a square. The sim's
reported pose matches each reference solution within 2 cm after 60 s
of driving.

## Drivetrain composition

Each drivetrain is a `trait` object held by the chassis, called every
substep to update per-wheel inputs and read per-wheel outputs:

```rust
pub trait Drivetrain: Send + Sync {
    /// Called at scene construction. Returns the wheel specs we should
    /// create and their mount transforms relative to chassis.
    fn wheels(&self) -> Vec<(WheelSpec, Transform)>;

    /// Translate per-motor voltage commands (from HAL) into per-wheel
    /// commands. Most drivetrains pass through 1:1; swerve routes drive
    /// voltages and separately processes steering voltages.
    fn update(&mut self, inputs: &MotorInputs, wheels: &mut [Wheel]);

    /// Any extra forces (e.g. mecanum roller force decomposition, swerve
    /// module torque). Called after per-wheel forces are computed.
    fn apply_derived_forces(&self, chassis: &mut RigidBody, wheels: &[Wheel]);
}
```

### Tank (differential)

```rust
pub struct TankDrivetrain {
    pub left_motors: Vec<MotorId>,   // all left-side motors ganged
    pub right_motors: Vec<MotorId>,
}
```

- 4 or 6 wheels in two rows. Front/back wheels on the same side share
  a motor group; all left motors get the same voltage, all right get
  the same.
- `update`: `v_left = sum(inputs[id]) / len(left)`, same for right. Each
  wheel on the left gets `v_left`.
- `apply_derived_forces`: nothing extra. Scrub emerges naturally from
  slip-based lateral friction (phase 4).
- Student API: `edu.wpi.first.wpilibj.drive.DifferentialDrive` just
  calls `leftMotor.set(x)` + `rightMotor.set(y)`; nothing drivetrain-
  specific needed on our side.

### Mecanum

```rust
pub struct MecanumDrivetrain {
    pub fl: MotorId, pub fr: MotorId,
    pub bl: MotorId, pub br: MotorId,
    // Roller angles: FL/BR are +45°, FR/BL are -45° (standard mecanum)
}
```

- 4 wheels, each with a 45° roller offset. In our wheel model: wheel
  forward axis is rotated 45° from the chassis forward.
- `update`: each motor drives one wheel. 1:1.
- `apply_derived_forces`: nothing extra. The roller geometry is baked
  into each wheel's forward axis (`WheelKind::Mecanum`); phase 4's
  slip calc produces force in the roller direction naturally. Lateral
  slip across the roller axis is huge (μ_lat ≈ 0.2 per the carpet
  table in phase 4), so sideways motion emerges only when all four
  rollers point sideways — i.e. classic mecanum strafing when
  `FL = +v, FR = -v, BL = -v, BR = +v`.
- Student API:
  `edu.wpi.first.wpilibj.drive.MecanumDrive.driveCartesian(x, y, rot)`.
  WPILib handles the motor mixing in Java; we just deliver the forces.

### Swerve

```rust
pub struct SwerveDrivetrain {
    pub modules: [SwerveModule; 4],
}

pub struct SwerveModule {
    pub drive_motor: MotorId,
    pub steer_motor: MotorId,
    pub steer_encoder: EncoderId,    // absolute encoder, read by student
    pub drive_encoder: EncoderId,
    pub mount: Transform,            // relative to chassis
    pub steer_angle: f64,            // integrated from steer motor
    pub steer_inertia: f64,          // small; module spins freely
}
```

- Each module has two motors. Drive motor spins the wheel; steer motor
  rotates the module (changes wheel forward axis).
- `update`:
  - Drive motor voltage → wheel voltage (phase 4 uses it).
  - Steer motor voltage → torque on module → integrate `steer_angle`
    with the module's rotational dynamics (much simpler than a wheel-
    on-ground; just inertia + viscous damping + motor torque).
- `apply_derived_forces`: nothing extra. Each wheel's forward axis
  rotates with its `steer_angle`; phase 4's model produces correct
  per-wheel force in the module's current pointing direction.
- Student API: typically a custom subsystem using
  `edu.wpi.first.math.kinematics.SwerveDriveKinematics` for inverse
  kinematics. Students write `module.setDesiredState(state)` in Java,
  which under the hood commands the drive voltage + a PID on the steer
  encoder. All of that stays in Java; we just need `setPWMSpeed` and
  `getAnalogInput` (for the steer encoder) to work.

### What stays in the wheel model vs the drivetrain

The wheel model (phase 4) is drivetrain-ignorant. It takes a wheel with
(radius, motor spec, gear ratio, forward axis, contact position) and
produces a force vector. Everything that distinguishes tank from
mecanum from swerve lives in the drivetrain: wheel count, mount
transforms, forward-axis mapping, motor-to-wheel routing.

Adds an extensibility story. Want a weird drivetrain (butterfly, tank-
tread, holonomic)? Write a new `Drivetrain` impl, compose existing
wheels. The sim doesn't need to grow a special case.

## Robot CAD / GLTF conventions

Each drivetrain's robot model is a GLTF with named bones:

```
robot/box_tank.glb
└── scene
    └── root               # chassis body
        ├── wheel_fl       # named bone; renderer updates rotation from sim
        ├── wheel_fr
        ├── wheel_bl
        ├── wheel_br
        └── _collider      # ignored visually; used for the physics collider
```

For mecanum: same 4 bones, GLTF models the 45° rollers visually.
For swerve: each module has TWO bones:

```
robot/box_swerve.glb
└── scene
    └── root
        ├── module_fl      # rotates around Z (steer)
        │   └── wheel_fl   # rotates around local Y (drive)
        ├── module_fr / wheel_fr
        ├── module_bl / wheel_bl
        └── module_br / wheel_br
```

The `Snapshot.EntityTransform.joints` field from phase 3 carries one
quaternion per named bone; three.js applies them to the GLTF's skeleton
in order. Joint order follows the GLTF's bone list — deterministic.

## Wiring to Java

Phase 1 proved the bridge pattern with `Timer`. Phase 5 adds the bulk
of the HAL methods needed for a drivetrain:

| Java method                            | Native | Reads                       | Writes                |
| -------------------------------------- | ------ | --------------------------- | --------------------- |
| `HAL.initializePWM(channel)`           | yes    | —                           | registers PWM channel |
| `HAL.setPWMSpeed(handle, speed)`       | yes    | —                           | motor voltage input   |
| `HAL.freePWM(handle)`                  | yes    | —                           | unregisters           |
| `HAL.initializeDIO(channel)`           | yes    | —                           | registers DI handle   |
| `HAL.getDIO(handle)`                   | yes    | sim's DIO state             | —                     |
| `HAL.setDIO(handle, value)`            | yes    | —                           | sim's DIO state       |
| `HAL.initializeAnalogInput(channel)`   | yes    | —                           | registers AI handle   |
| `HAL.getAnalogVoltage(handle)`         | yes    | sim's AI state              | —                     |
| `HAL.initializeEncoder(a, b, reverse)` | yes    | —                           | registers encoder     |
| `HAL.getEncoder(handle)`               | yes    | wheel's integrated position | —                     |
| `HAL.resetEncoder(handle)`             | yes    | —                           | zeros encoder         |
| `HAL.getEncoderRate(handle)`           | yes    | wheel's current rate        | —                     |
| `RobotController.getBatteryVoltage`    | yes    | sim's battery               | —                     |
| `DriverStation.isEnabled`              | yes    | sim's match state           | —                     |
| `DriverStation.getStickAxis`           | yes    | shared input state          | —                     |
| `DriverStation.getStickButton`         | yes    | shared input state          | —                     |
| `Notifier.*`                           | yes    | virtual time                | —                     |

Roughly 50 natives — the "v1 slice" from the overall parity estimate.
Each is 10-30 LOC of Rust using the bridge macro from phase 1 plus
reads/writes against `wpilib_sim::state`.

Encoder subtlety: real encoders read **wheel rotation**, not chassis
motion. If a wheel is slipping, the encoder keeps counting even though
the robot isn't moving. This is a feature — students learn to combine
encoders with a gyro for accurate odometry. Our sim gets this right
automatically because phase 4's wheel model integrates `ω` from motor
torque minus ground reaction torque; a locked wheel has `ω = 0`, and a
spinning-in-air wheel has `ω` evolving from motor torque alone.

## Levels this phase ships

Three reference levels proving each drivetrain works end-to-end:

- `crates/wpilib_sim/src/levels/drive_square_tank.rs`
- `crates/wpilib_sim/src/levels/drive_square_mecanum.rs`
- `crates/wpilib_sim/src/levels/drive_square_swerve.rs`

Each has a `#[test] fn reference_solution_drives_a_square()` that
constructs the level, injects a scripted Java program (from a fixture
file; the reference `Drivetrain.java` for that drivetrain), runs for
60 virtual seconds, and asserts final pose is near (0, 0) with
cumulative path length ≈ 4m (1m sides).

Reference `Drivetrain.java` files live under
`content/units/*/_shared/reference_solutions/` (lesson content area;
normal CLAUDE.md rules about not editing content don't apply here
because these are AI-authored scaffolding for the sim, not pedagogy —
but keep them minimal and clearly labeled).

## Verification

Native:

- `cargo test -p wpilib_sim tests::drivetrain::` runs the three level
  `drive_square` tests headless.
- `cargo test -p wpilib_sim tests::wheel_model::` still passes
  (regression check on phase 4).
- Determinism test: run `drive_square_tank` twice with the same seed,
  assert snapshot sequences are byte-identical.

Browser:

- `web/tests/drivetrain-tank.test.ts` runs the full pipeline with the
  tank level + reference solution; asserts the simulated pose ends
  within 5 cm of origin and the HUD-reported travel distance is ≈ 4 m.
- Same for mecanum + swerve.

## Scope explicitly OUT

- **Odometry / pose estimation** is Java code written by students;
  `wpimath`'s kinematics classes handle it. We just need encoders
  (done) and a gyro (deferred to phase 6 — gyros are sensors; the
  pose-estimation code is in `wpimath`, already Java).
- **Arm / elevator** — distinct subsystem, phase 6.
- **Gyro simulation** — simple integration of chassis angular velocity
  with optional Gaussian noise. ~50 LOC. Belongs here or in phase 6;
  include it here since reference solutions need it for odometry.
- **Drive-by-wire assist** (traction control, slew limiting, auto-
  align). Student code; nothing special on our side.
- **Non-flat fields** — ramps, bumps, defense zones. Future phases.

## Open questions

1. **Gyro drift model?** Real NavX ADIS16470 drift is maybe 0.1°/s.
   Add it with a configurable per-level magnitude. Students can learn
   to wrap drift correction with a vision pipeline (stub for v1;
   actual vision later).
2. **Simulated CAN latency.** Real CAN bus adds 1-10 ms per round-trip.
   Not important for a sim unless a lesson specifically teaches CAN
   timing. Skip for v1.
3. **Swerve module back-drive.** When a swerve wheel's drive motor is
   un-powered and the chassis moves, does the drive wheel spin up to
   match the ground? Yes, physically. Phase 4's wheel model handles
   this automatically — `ω` evolves from reaction torque even with
   `V = 0`. No extra work.

## Critical files

- `crates/wpilib_sim/src/drivetrain/{tank,mecanum,swerve}.rs` — the
  three implementations
- `crates/wpilib_sim/src/drivetrain/mod.rs` — `Drivetrain` trait
- `crates/wpilib_sim/src/entities.rs` — add robot variants
  (`robot/box_tank`, `robot/box_mecanum`, `robot/box_swerve`)
- `packages/sim-three/assets/robot/box_{tank,mecanum,swerve}.glb` —
  three new models
- `crates/wpilib_hal/src/{pwm,dio,encoder,analog,power}.rs` — ~50 new
  natives
- `crates/wpilib_sim/src/levels/drive_square_{tank,mecanum,swerve}.rs`
- `crates/wpilib_sim/tests/drivetrain/*.rs` — native determinism +
  reference-solution tests
- `web/tests/drivetrain-{tank,mecanum,swerve}.test.ts` — browser E2E
- `content/units/*/_shared/reference_solutions/Drivetrain{Tank,Mecanum,
Swerve}.java` — reference Java (scaffolding, not lesson content)
