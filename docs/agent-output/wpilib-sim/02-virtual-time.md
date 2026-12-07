# Phase 2 — Virtual time

## Context

Phase 1 proved the HAL bridge. Everything grounded in wall-clock time.
Phase 2 switches the sim clock to **virtual time**: Java drives the
sim's tick, not the other way around. This is a load-bearing decision
for every later phase — replay, grading, physics determinism, fast-
forward mode — and small to retrofit if we do it now; expensive if
we don't.

### Why

A FRC robot's control loop runs at a fixed rate (50 Hz typical). In real
hardware, `Thread.sleep(20)` yields the thread for ~20 ms and the FPGA
clock advances freely. In sim, if `Thread.sleep(20)` really blocks for
20 ms:

- Replay is non-deterministic (OS scheduler jitter, GC pauses).
- "Run this auto 100× and check it scores" takes 100× real time.
- Physics advances by variable amounts per Java tick.
- `Timer.getFPGATimestamp()` return value depends on `Thread.sleep`
  accuracy.

Virtual time makes the Java loop **the clock**: `Thread.sleep(ms)` is a
no-op on wall-clock, but **advances a virtual clock by exactly `ms`
milliseconds** and gives the sim engine a chance to catch up to the new
virtual time.

### What changes in student-visible behavior

Mostly nothing. `Thread.sleep(20)` still "sleeps 20 ms" from the
program's perspective. `Timer.getFPGATimestamp()` still returns
monotonic seconds since program start. `System.currentTimeMillis()`
still returns milliseconds.

What's different:

- A tight loop that doesn't sleep cooks the CPU in real time (phase 2
  does not fix infinite loops — that's the memory cap / watchdog from
  earlier plans).
- A robot program running `while (true) { Thread.sleep(20); tick(); }`
  completes a full "match" in near-zero wall time when sim mode is set
  to `fast-forward`. Perfect for CI grading.
- `System.currentTimeMillis()` under sim mode returns virtual time
  tied to the virtual clock's base (not the Unix epoch). Reasonable;
  matches how a RoboRIO's clock behaves before it syncs to DS.

## Protocol

A new WIT host interface for sim time:

```wit
// crates/runtime/wit/runtime.wit (append)
interface sim {
    /// Current virtual time in microseconds since VM start.
    now-us: func() -> u64;
    /// Advance virtual time to `target-us`. Sim engine ticks physics up
    /// to this point. Returns the virtual time after advancement — may
    /// be > requested if the engine advanced past (fixed step align).
    advance: func(target-us: u64) -> u64;
    /// Publish the current sim state to any attached sim worker. No-op
    /// if the session's visualizer is off. Called by the engine at tick
    /// boundaries, not by the guest.
    publish: func(bytes: list<u8>);
}
```

The engine runs **inside the inner worker**, not the sim worker — the
sim worker is the renderer. "Sim engine" and "sim worker" are different
things. The engine is a Rust library linked into the ristretto wasm
module (via `wpilib_sim` crate as `cdylib` + `rlib` so both uses work).

`host::sim::advance` is the key call: the guest asks the engine to
advance to a given time; the engine ticks physics in fixed substeps up
to that time; returns the time it actually reached.

## Thread.sleep + friends — rewired

Ristretto's `Thread.sleep` intrinsic currently does
`std::thread::sleep(duration)` on wasm. Under sim mode, that becomes:

```rust
// crates/ristretto_wpilib_bridge/src/overrides/thread.rs (new)
wpilib_override! {
    "java/lang/Thread.sleep0(J)V" => sim_sleep,
    "java/lang/Thread.sleepNanos0(J)V" => sim_sleep_nanos,
}

fn sim_sleep(_env: &JniEnv, _class: *mut c_void, millis: i64) {
    let now = host::sim::now_us();
    host::sim::advance(now.saturating_add((millis * 1000) as u64));
}
```

The `wpilib_override!` macro is the same bridge from phase 1 but marked
"replace, don't supplement" — it takes priority over ristretto's own
intrinsic by registering last. Ristretto's registry already supports
overrides (`ristretto_intrinsics/src/registry.rs` has a replace path).

`Timer.getFPGATimestamp()` rewires to `host::sim::now_us() / 1_000_000`.
`System.currentTimeMillis()` rewires to the same, plus a virtual-epoch
base (configured per session — normally `Date.now()` at session start,
so wall-clock-ish values if the student queries Unix time).

Other "time flows" in Java:

- `java.lang.System.nanoTime` → virtual ns
- `java.util.Timer` + `Thread.sleep` chain → virtual
- `java.util.concurrent.locks.LockSupport.parkNanos` → virtual
- `Object.wait(timeout)` → the `wait` intrinsic's timeout path
  → virtual. Non-timed `wait` stays cooperative-blocking on a monitor.

**Each of these is a ristretto intrinsic override.** ~6 overrides total;
~200 LOC.

## Fixed step size

The sim engine ticks physics at **4 kHz** internally — 250 µs substeps.
A Java robot loop at 50 Hz = one `advance` call per 20 ms = 80 substeps
per Java tick. Overkill for most physics but gives wheel friction
calculations room to behave at high speeds without integration error.

Why 4 kHz specifically:

- rapier3d is stable at sub-millisecond substeps.
- 250 µs is finer than any WPILib timing a student can configure.
- Wheel slip calculations need frequent updates during rapid dynamics
  (spinning wheels, hard braking). 1 kHz would be the floor; 4 kHz
  gives margin.

`advance(target_us)` does `ceil((target_us - now_us) / 250)` substeps.
On a tick where Java calls `advance` with a target not aligned to 250 µs
boundaries, we round the return value up to the nearest boundary. The
guest sees "now_us may be slightly later than you asked"; the invariant
is "monotonic, no missed time."

## Session modes

Three modes selectable per session; expose as a new option on
`createSession`:

```ts
createSession({
  providers,
  simTime: "wall" | "paced" | "fast-forward",
});
```

- `wall` — virtual time tracks wall clock 1:1. Each `advance(target)`
  waits (via JSPI) until wall clock reaches target, then ticks the
  engine. Feels real; good for free-drive demos.
- `paced` — virtual time runs as fast as the CPU will take it, but the
  sim worker renders only at ~60 Hz (drops frames to keep up). Good for
  grading when you also want to watch a replay.
- `fast-forward` — pure virtual time, no wall-clock pacing, no
  rendering. Headless. A 2:15 match completes in whatever time the CPU
  takes — usually < 1 s. For CI.

The `wall` mode's JSPI wait uses `wasi:clocks/monotonic-clock.subscribe-
duration` (which we already proved works end-to-end after the JSPI
switch in earlier plans). For `paced` and `fast-forward`, we never call
the clock import — virtual time advances freely.

## What tests need to look like

```rust
// crates/wpilib_sim/tests/virtual_time.rs
#[test]
fn thread_sleep_advances_virtual_clock_exactly() {
    let mut sim = Sim::fast_forward();
    sim.inject_java_program(r#"
        class Main {
            public static void main(String[] args) {
                long t0 = System.nanoTime();
                Thread.sleep(100);
                long t1 = System.nanoTime();
                System.out.println(t1 - t0);
            }
        }
    "#);
    let (stdout, _) = sim.run_match(Duration::from_secs(10)).unwrap();
    let delta_ns: u64 = stdout.trim().parse().unwrap();
    // 100 ms = 100_000_000 ns, aligned to 250 µs = 250_000 ns step
    assert_eq!(delta_ns, 100_000_000);
}

#[test]
fn fast_forward_runs_a_match_in_under_one_second_wall() {
    let mut sim = Sim::fast_forward();
    sim.inject_java_program(FIFTY_HZ_LOOP);
    let start = Instant::now();
    sim.run_match(Duration::from_secs(135)).unwrap();  // 2:15 match
    assert!(start.elapsed() < Duration::from_secs(1));
}
```

Plus a browser-mode test that proves `wall` mode wall-clock-waits
correctly via JSPI (already implicitly covered by the existing pipeline
test that uses `Thread.sleep` — but add an explicit assertion that the
test takes ≥ 100 ms of wall time).

## Interaction with existing `Timings`

`@week0/execution`'s timing hooks (`vm-run`, etc) are wall-
clock. That's correct and should stay — they measure **engineering
cost**, not **virtual sim duration**. We add a new timing stream from
the sim engine itself (`sim-tick-count`, `sim-virtual-s`) that the UI
can display alongside wall timings.

## Scope explicitly OUT

- The actual physics engine. `advance` is a no-op bump-the-clock function
  in this phase; phase 3 wires it to rapier3d.
- Fast-forward UI toggle. Session mode is set via config for now; a
  button comes later.
- Replay recording. Phase 8.
- `System.currentTimeMillis` virtual-epoch base configurability. Hard-
  code to `Date.now()` at session start; expose later if lessons need
  deterministic epochs.

## Critical files

- `crates/runtime/wit/runtime.wit` — add `interface sim`
- `crates/runtime/src/component.rs` — install sim-time intrinsic
  overrides at VM start; thread the engine handle
- `crates/wpilib_sim/src/clock.rs` — the virtual clock itself
- `crates/ristretto_wpilib_bridge/src/overrides/thread.rs` — new
  sleep/sleepNanos/park overrides
- `crates/ristretto_wpilib_bridge/src/overrides/system.rs` —
  currentTimeMillis / nanoTime overrides
- `packages/execution/src/types.ts` — `simTime: "wall" | "paced" |
"fast-forward"` option on `CreateSessionOptions`
- `packages/execution/src/session.ts` — plumb through to the WIT host
  binding at instantiate
- `crates/wpilib_sim/tests/virtual_time.rs` — new unit tests
