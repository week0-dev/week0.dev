# Phase 4 — Wheel friction model

## Context

Phase 3's chassis translates in response to a direct force input. That's
a Nintendo-driving-game kinematic model and lies about every FRC
drivetrain:

- Skid-steer (tank) **scrubs**. The inside wheels drag sideways across
  the carpet during a turn; the robot resists rotation proportional to
  wheelbase × carpet friction. Simulating that as "apply torque, divide
  by inertia" gives a car-like turning radius that doesn't match
  reality at all.
- Mecanum wheels decompose force along 45° rollers. Each wheel can only
  push along that roller axis. Lateral slip at mecanum rollers governs
  how snappy or sloppy the drive feels.
- Swerve modules point each wheel independently. The wheel can only
  push forward along its facing — any sideways motion is slip. "How
  sticky" each wheel is governs whether a swerve feels like a
  helicopter or a shopping cart.
- Weight transfer matters. Hard forward acceleration loads the rear
  wheels and unloads the front; if front sensors are reading, student
  needs to feel this. On a two-stage arm robot that extends, the center
  of gravity moves and the wheel load distribution shifts too.
- Battery sag matters. Fully-stalled motors at low battery produce less
  torque; the wheels push less; the robot behaves differently. Students
  tuning a constant-power auto routine learn a bad habit if battery sag
  is absent.

The user asked for "the realer the better." This plan implements a
**slip-based tire force model with dynamic normal loads**. Not F1-sim
grade, but closer to what Forza does than what Mario Kart does. Enough
realism that FRC-native drivers feel at home and students develop
tuning intuition that transfers.

## The physics, stated plainly

Each wheel every substep:

1. **Compute the contact frame.** For a vertical wheel on a flat floor,
   the forward direction is the wheel's rotation axis crossed with the
   ground normal. The lateral direction is orthogonal in the ground
   plane. For a cambered or canted wheel (swerve modules can have
   small camber), project into the local ground plane.

2. **Compute slip.**
   - **Longitudinal slip ratio**:
     `κ = (ω·r − v_long) / max(|v_long|, v_eps)`
     where `ω` is wheel angular velocity, `r` is wheel radius, `v_long`
     is the wheel center's velocity projected onto the forward axis,
     `v_eps` is a floor (0.1 m/s) to avoid division by zero at rest.
   - **Lateral slip angle**:
     `α = atan2(v_lat, max(|v_long|, v_eps))`
     where `v_lat` is the wheel center's velocity on the lateral axis.

3. **Compute normal load.** Start with static load (chassis weight ÷ 4
   for a four-wheel robot). Add weight-transfer corrections:
   - Longitudinal transfer: `ΔF_z_long = (h_cog · m · a_long) / wheelbase`
     adds to rear wheels, subtracts from front, during forward
     acceleration.
   - Lateral transfer: `ΔF_z_lat = (h_cog · m · a_lat) / track`
     adds to outside wheels during a turn.
   - Arm/elevator shift: if articulated bodies have moved, recompute the
     chassis center-of-mass; the static load distribution shifts.
   - Clamp to `[0, ∞)`. A wheel with zero load produces zero friction
     and can't be commanded to spin-up usefully.

4. **Compute tire forces.** Pacejka Magic Formula, single-term form:

   ```
   F = D · sin(C · atan(B · slip − E · (B · slip − atan(B · slip))))
   ```

   Where `slip` is κ for longitudinal, tan(α) for lateral; `B`, `C`,
   `D`, `E` are surface + tire-dependent coefficients; and `D = μ · F_z`
   for the peak force.

   At tractable fidelity: use a simplified form,

   ```
   F_long = F_z · μ · smooth_sat(κ, κ_peak)
   F_lat  = F_z · μ · smooth_sat(tan(α), α_peak)
   ```

   where `smooth_sat(x, x_peak)` is `x / (1 + |x / x_peak|^2)^0.5`, a
   cheap sigmoid that saturates at 1 as |x| grows. This gives us the
   Pacejka shape (linear near zero, peak around `x_peak`, slight falloff
   past) without the four-coefficient fitting exercise.

5. **Enforce the friction circle.** The combined force vector can't
   exceed `μ · F_z`:

   ```
   F_total = sqrt(F_long² + F_lat²)
   if F_total > μ · F_z:
       scale = (μ · F_z) / F_total
       F_long *= scale
       F_lat *= scale
   ```

   This is what makes "braking while turning" realistic: a hard turn
   eats the friction budget and locks the wheels longer than they
   would on a straight-line brake.

6. **Apply.** Add `F_long · forward + F_lat · lateral` as an external
   force at the wheel's contact point. rapier3d integrates the force
   into chassis linear and angular velocity.

### Carpet anisotropy (FRC-specific)

Standard FRC carpet is a nylon loop pile laid in one direction. Wheels
rolling WITH the pile encounter one μ; perpendicular to the pile,
another (lower) μ. The effect is small but real — teams who do
asymmetric auto-tuning notice.

```rust
pub struct Surface {
    // Longitudinal (with-pile) and lateral (across-pile) friction
    // coefficients. For carpet, mu_lat < mu_long by ~10-15%.
    pub mu_long: f64,
    pub mu_lat: f64,
    // Pile direction unit vector in world coordinates.
    pub pile_direction: Vector2<f64>,
}
```

Each wheel's `μ` is interpolated based on the angle between its forward
axis and the pile direction. For a tank robot driving perpendicular to
the pile, outside wheels during a right-angle turn briefly experience
lower lateral μ than their own longitudinal μ — asymmetric scrub.

Values for FRC carpet (measured in literature, not canonical):

```
Standard pneumatic wheel on FRC carpet:
  mu_long ≈ 1.1    (rolling)
  mu_lat  ≈ 0.95
Colson wheel on FRC carpet:
  mu_long ≈ 1.2
  mu_lat  ≈ 1.05
Pneumatic on smooth concrete:
  mu_long ≈ 0.7
  mu_lat  ≈ 0.6
Mecanum roller on carpet:
  mu_long ≈ 1.0    (along the roller axis)
  mu_lat  ≈ 0.2    (perpendicular — rollers spin freely)
```

Surface instances are per-level. Carpet is default for FRC.

## Motor torque → wheel

The wheel speed `ω` evolves from motor torque:

```
I_wheel · dω/dt = τ_motor · gear_ratio − τ_reaction
```

`τ_motor` depends on motor type, voltage, and current speed. For CIM
(common FRC motor, soon deprecated but fine for sim), stall torque is
2.42 N·m at 12 V, free speed 5330 RPM. At speed ω_motor:

```
τ_motor = stall_torque · (1 − ω_motor / free_speed) · (V / 12.0)
```

`V` is applied voltage, which depends on:

- Commanded motor output (`-1.0..1.0` from Java)
- Battery voltage — sags under load; v1 model it as
  `V_bat = 12.5 - 0.5 · total_current`
  where total current is the sum of all motor currents in the simulation.
- Current limiting if the student enables it (`.setSmartCurrentLimit`).

`τ_reaction` is the sum of:

- Friction from the ground (`F_long · r`, opposing wheel spin)
- Bearing + gearbox losses (small constant; v1 ignores)

### Motor catalog

```rust
pub struct MotorSpec {
    pub free_speed_rpm: f64,
    pub stall_torque_nm: f64,
    pub stall_current_a: f64,
    pub free_current_a: f64,
}

impl MotorSpec {
    pub const CIM: Self = ...;
    pub const NEO: Self = ...;
    pub const FALCON500: Self = ...;
    pub const KRAKEN_X60: Self = ...;
    pub const NEO_VORTEX: Self = ...;
    pub const NEO_550: Self = ...;
}
```

Students who swap `new SparkMax(id, MotorType.kBrushed)` for
`new TalonFX(id)` see different drivetrain behavior because the sim
has the real curves.

## Integration with rapier3d

rapier3d has a built-in `WheelJoint` abstraction (via `MultibodyJoint`)
but it's not sophisticated enough for slip-based forces. Instead:

- Each wheel is a **virtual** entity (no rapier body). The chassis is
  the only body getting forces.
- Each substep, for each wheel, compute slip + force, then call
  `rigid_body.add_force_at_point(force_vec, contact_point, true)`.
- Wheel rotation state (`ω`) is simulated out-of-band — a scalar per
  wheel we integrate ourselves from motor torque and ground reaction
  torque.

Benefits: we don't fight rapier's joint solver, physics stays
deterministic, and the wheel model is pluggable (swap in Pacejka later
without touching rapier).

Downsides: no automatic suspension articulation; the chassis is
rigidly offset from each wheel. Fine for FRC (robots are nearly rigid;
suspension is the exception, not the rule).

## Rollover + wheel lift

Weight-transfer calculation says one wheel is at `F_z = 0`. Two options:

1. **Trust the math.** `F_z = 0` → friction = 0 → wheel spins free.
   Student feels "robot tips, spins out, falls back on the recovering
   wheel." Numerically brittle if wheel load oscillates around zero.
2. **Clamp.** `F_z >= F_z_min` where `F_z_min = 0.05 · mg`. Wheel
   always has some phantom load even if lifted. Numerically stable;
   physically incorrect for extreme cases.

**Go with (1), with velocity-based damping** to prevent oscillation:
treat the chassis as a rigid body in rapier, let rapier's integrator
handle the roll dynamics. When a wheel lifts, friction goes to zero,
chassis angular velocity continues. rapier catches it when the wheel
contacts again.

Not perfect — a 100% tip-over sim would need suspension modeling —
but good enough for a lesson about "don't accelerate while turning."

## Student-visible knobs

Each wheel's parameters are configurable in the Rust level definition,
NOT in Java (students don't tune the sim — that's cheating):

```rust
WheelSpec {
    kind: WheelKind::Colson,     // or Pneumatic, Mecanum, Swerve
    radius_m: 0.0762,
    width_m: 0.0254,
    motor: MotorSpec::NEO,
    gear_ratio: 10.71,
    inertia_kgm2: 0.00125,       // rotational inertia of the wheel + gearbox output
    slip_peak_long: 0.1,         // Pacejka κ_peak, typical 0.05-0.15
    slip_peak_lat_rad: 0.15,     // Pacejka α_peak in radians, typical 0.1-0.3
}
```

Mecanum rollers get a `WheelKind::Mecanum { roller_angle_deg: 45.0 }`;
the force vector is rotated into the roller frame before applying. See
phase 5 for the per-drivetrain wiring.

## Simulation cost

Per substep per wheel: ~40 floating-point ops. 4 wheels × 4000 Hz = 16k
ops × 40 = 640k fp ops/s. On a modern CPU in wasm, well under 1% of a
core. Rapier's own step dominates (~10% at 4 kHz with one chassis
body).

If swerve (8 wheels total, 4 modules × 2 contact points each), double
it. Still trivial.

## Testing the model

Three native tests pin the key behaviors:

```rust
// crates/wpilib_sim/tests/wheel_model.rs

#[test]
fn freely_rolling_wheel_has_near_zero_slip() {
    let mut sim = Sim::headless();
    sim.set_chassis_velocity(5.0 /* m/s forward */);
    let wheel = sim.wheel(0);
    wheel.set_motor_voltage(0.0);  // coast
    sim.step(1.0);  // 1 virtual second
    assert!(wheel.slip_ratio().abs() < 0.01);
}

#[test]
fn locked_wheel_slides() {
    // All force bounded by μ·F_z when |κ| is huge
    let mut sim = Sim::headless();
    sim.set_chassis_velocity(5.0);
    let wheel = sim.wheel(0);
    wheel.set_motor_torque_direct(-1000.0);  // hard brake far past saturation
    sim.step(0.1);
    let f = wheel.friction_force();
    let bound = wheel.mu() * wheel.normal_load();
    assert!(f.norm() <= bound * 1.01);  // within 1% of friction circle
}

#[test]
fn skid_steer_turn_produces_lateral_scrub() {
    let mut sim = Sim::headless();
    let mut chassis = TankBuilder::default_4wd().build(&mut sim);
    chassis.set_wheel_voltages(12.0, -12.0, 12.0, -12.0);  // point turn
    sim.step(0.5);
    let outside = chassis.wheel(WheelIdx::FrontRight).slip_angle().abs();
    assert!(outside > 0.1);  // > ~6 deg of slip during the turn
}
```

Browser-mode end-to-end test proves the Java-facing effect:

```java
// Drive forward for 2 seconds, measure actual travel
Drivetrain drive = new Drivetrain();
drive.arcadeDrive(1.0, 0.0);
double t0 = Timer.getFPGATimestamp();
while (Timer.getFPGATimestamp() - t0 < 2.0) {
    Thread.sleep(20);
}
drive.stop();
System.out.println("traveled=" + drive.getPoseX());
```

Expected distance: with CIM at full voltage, 10.71:1 ratio, 6" wheels,
from rest for 2 s: ≈ 3.0–3.5 m. If students write a bad PID that
oscillates, they see the robot move less. Grading hooks on this.

## Scope explicitly OUT

- Full Pacejka '94 or '96 (five-coefficient fit per tire+surface combo).
  Simplified sat form is close enough; the fitting work isn't worth it
  for a learning platform.
- Suspension. Rigid chassis-to-wheel offset. A later phase could add
  simple spring-damper suspension if a lesson needs it.
- Tire warm-up / temperature. Not relevant to FRC.
- Aerodynamic drag. Robots max out around 4 m/s; air drag is negligible.
- Multi-surface in a single level (half-carpet, half-concrete). Add if
  a lesson wants it; v1 is single-surface per level.
- Thermal motor model (motor loses torque when hot). Add to vendor-lib
  phase if CTRE's thermal limiting is asked for.

## Open decisions for this phase

1. **Use rapier3d's `add_force_at_point` or `apply_impulse`?** Impulses
   are easier to tune per-step but unusual for continuous forces. Force
   is correct; just make sure each substep applies force once.
2. **Handle wheel inertia as per-wheel scalar or model the gearbox+motor
   together?** Per-wheel scalar `I = I_wheel + I_motor · gear_ratio²`
   suffices and matches how teams reason. Settled.
3. **At rest, longitudinal slip ratio is 0/0.** Handle via `v_eps` floor
   (noted above). Watch for sustained-near-zero-velocity numerical
   drift; add a "static friction" shortcut if observed in practice
   (below `v_eps` and `|κ·v_eps|` small: wheel fully grips, no slip).

## Critical files

- `crates/wpilib_sim/src/wheel.rs` — the model itself; ~400 LOC
- `crates/wpilib_sim/src/surface.rs` — `Surface` struct, carpet constants
- `crates/wpilib_sim/src/motor.rs` — motor catalog + voltage-to-torque
- `crates/wpilib_sim/src/battery.rs` — V_bat sag model
- `crates/wpilib_sim/src/wheel/pacejka.rs` — simplified-sat form,
  reusable across tests
- `crates/wpilib_sim/tests/wheel_model.rs` — rolling / locked / scrub
  unit tests
- `crates/wpilib_sim/tests/battery_sag.rs` — stalled-motor voltage drop
- `crates/wpilib_hal/src/pwm.rs` — `HAL.setPWMSpeed` wired to the
  per-motor voltage input of the sim
- `crates/wpilib_hal/src/power.rs` — `RobotController.getBatteryVoltage`
  reads from the sim's battery
