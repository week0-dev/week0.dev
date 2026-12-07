# Phase 1 — allwpilib submodule + HAL bridge scaffold

## Context

First piece of concrete work. Lands the vendor submodule, creates the
three empty crate scaffolds, and ends with a single working native
method — `Timer.getFPGATimestamp()` — called from Java, dispatched
through ristretto, resolved by our bridge, implemented in Rust, returned
to Java as a `double`. If this works, the pattern scales to the other
several hundred natives.

Scope deliberately tiny. Everything downstream depends on getting the
JNIEnv shim + bridge macro right; proving it with one method is cheaper
than building fifty and discovering the shim's wrong.

## Change set

### 1. Submodule

```
vendor/allwpilib    # https://github.com/wpilibsuite/allwpilib, shallow
```

`--depth=1` only. ~300 MB working tree. Reference-only; nothing in our
build imports from it. Matches the `vendor/vscode` pattern already in
`CLAUDE.md`.

### 2. Crate scaffolds

```
crates/
├── wpilib_hal/
│   ├── Cargo.toml                  # crate-type = ["staticlib", "rlib"]
│   ├── src/
│   │   ├── lib.rs                  # extern "C" fn Java_* only
│   │   └── timer.rs                # Java_edu_wpi_first_wpilibj_Timer_getFPGATimestamp
│   └── tests/
├── wpilib_sim/
│   ├── Cargo.toml                  # just a stub; grows in phase 3
│   └── src/lib.rs                  # pub struct SimState { fpga_start: Instant, … }
└── ristretto_wpilib_bridge/
    ├── Cargo.toml
    ├── src/
    │   ├── lib.rs                  # macro definition + registration
    │   ├── env.rs                  # JNIEnv shim (minimal: just enough for Timer)
    │   └── marshal.rs              # Parameters ↔ jvalue conversion
    └── tests/
```

Top-level `Cargo.toml` workspace adds `crates/wpilib_hal`,
`crates/wpilib_sim`, `crates/ristretto_wpilib_bridge`. All three compile
to `wasm32-wasip2` alongside `runtime`.

### 3. The bridge: how an intrinsic becomes an extern "C" call

Ristretto's `#[intrinsic_method("edu/wpi/first/wpilibj/Timer.getFPGATimestamp()D", Any)]`
takes `(thread, parameters) -> Result<Option<Value>>`. JNI's equivalent
is `extern "C" fn Java_...(env, class, ...) -> jdouble`. The bridge is
a declarative macro that generates the ristretto-shaped function, decodes
`Parameters` into jvalue-like args, builds a fake `JNIEnv`, and calls
the extern-C implementation.

```rust
// ristretto_wpilib_bridge::wpilib_intrinsic!
//
// Expands to:
//   #[intrinsic_method("edu/wpi/first/wpilibj/Timer.getFPGATimestamp()D", Any)]
//   pub async fn __bridge_timer_get_fpga_timestamp<T: Thread + 'static>(
//       thread: Arc<T>,
//       _params: Parameters,
//   ) -> Result<Option<Value>> {
//       let env = JniEnv::from_thread(&thread);
//       let value = unsafe {
//           Java_edu_wpi_first_wpilibj_Timer_getFPGATimestamp(&env, std::ptr::null_mut())
//       };
//       Ok(Some(Value::Double(value)))
//   }

wpilib_intrinsic! {
    "edu/wpi/first/wpilibj/Timer.getFPGATimestamp" () -> double
    => Java_edu_wpi_first_wpilibj_Timer_getFPGATimestamp
}
```

The macro form carries exactly the JNI mangled name + Java signature; it
generates both the intrinsic registration AND asserts the extern-C
function exists with the right signature.

### 4. Minimal JNIEnv shim

For `Timer.getFPGATimestamp` we need almost nothing — no field access,
no method calls, no strings, no arrays. Just a `JniEnv` struct with a
thread handle. Fields:

```rust
#[repr(C)]
pub struct JniEnv {
    // Pointer to a vtable the extern-C code can use for JNI calls.
    // For v1 the vtable is minimal; grows in later phases.
    pub functions: *const JniFunctions,
    // Non-JNI: ristretto thread handle we tunnel back for upcalls.
    pub(crate) thread: *mut (),
}
```

We don't need a real jni.h-compatible vtable until a native method needs
to call back into Java (`env->GetMethodID`, `env->CallObjectMethod`).
Timer doesn't. HAL mostly doesn't either — most natives just read/write
local state. The shim grows lazily as new natives demand new JNIEnv
functions.

### 5. First real implementation

```rust
// crates/wpilib_hal/src/timer.rs
use crate::sim_state;

#[no_mangle]
pub extern "C" fn Java_edu_wpi_first_wpilibj_Timer_getFPGATimestamp(
    _env: *const JniEnv,
    _class: *mut c_void,
) -> f64 {
    sim_state::fpga_seconds()
}
```

`sim_state::fpga_seconds()` returns wall-clock monotonic time for v1.
Phase 2 swaps it for virtual time.

### 6. Register the bridge

The outer runtime (`crates/runtime/src/component.rs`) currently auto-
registers ristretto's built-in intrinsics. We need `wpilib_hal`'s
extern-Cs linked AND the bridge's generated intrinsics registered. One
new line in `run_classes_async`:

```rust
ristretto_wpilib_bridge::register();   // adds all WPILib intrinsics
```

The bridge macro registers via a `#[linkme]` / `inventory` slice so
adding a new `wpilib_intrinsic!` anywhere picks it up.

## Integration verification

End-to-end test: compile a Java program that calls
`Timer.getFPGATimestamp()` via teavm, run it under ristretto, assert
the returned value is monotonically increasing.

```java
// web/tests/fixtures/java/wpilib-timer.java (or inline in the test)
class Main {
  public static void main(String[] args) {
    double t0 = edu.wpi.first.wpilibj.Timer.getFPGATimestamp();
    Thread.sleep(50);  // phase 2 will make this virtual
    double t1 = edu.wpi.first.wpilibj.Timer.getFPGATimestamp();
    System.out.println("delta=" + (t1 - t0));
  }
}
```

This requires `wpilibj.jar` to be loadable by ristretto. Build-jdk gains
a sibling command `build-wpilib-bundle` that extracts `wpilibj`,
`wpimath`, `wpiutil`, `hal` Java class files from
`vendor/allwpilib/.../build/libs/*.jar` (built by their Gradle once,
checked into our bundling dist). Mounted at `/bundles/wpilib/` alongside
`/bundles/jdk/`; added to the classpath.

Alternative: pull pre-built jars from `frcmaven.wpi.edu` instead of
building from source. Smaller submodule footprint, external dependency.
Decision deferred to build-time — the submodule is reference anyway.

Test suite additions:

- `web/tests/wpilib-timer.test.ts` — browser-mode, runs the Java above
  through `compileAndRun`, asserts `delta` ≥ 50 (wall) / ≥ 0 after
  phase 2 lands virtual time.
- `cargo test -p ristretto_wpilib_bridge` — unit tests for the bridge
  macro expansion (trybuild) and the JniEnv shim.

## Regression invariants

The three cross-phase invariants from `00-overview.md`:

1. `pnpm --filter week0-web test:pipeline` still passes.
2. `pnpm --filter @week0/execution test` still passes.
3. `cargo test --workspace --exclude profile` stays green (now with
   the three new crates).

## Scope explicitly OUT

- Any HAL native beyond Timer. Second native is one line of macro, but
  this phase is about proving the macro first.
- WPILib jar building. Hand-stage once in this phase; proper
  `build-wpilib-bundle` command is its own task after this lands.
- Virtual time. Timer returns wall-clock for now; phase 2.
- Any sim engine beyond `SimState { fpga_start: Instant }`.
- Any `System.loadLibrary` interception. Ristretto just gets to
  the intrinsic directly because the registration happens at VM boot,
  not via `loadLibrary`. If WPILib Java insists on calling
  `System.loadLibrary("wpilibJNI")` and that throws on wasm — we add a
  `java.lang.System.loadLibrary0` intrinsic override that no-ops for
  `"wpilibJNI"`. Small fix; include in this phase if testing hits it.

## Critical files

- `vendor/allwpilib` — new submodule
- `Cargo.toml` — workspace members list
- `crates/wpilib_hal/{Cargo.toml, src/lib.rs, src/timer.rs}`
- `crates/wpilib_sim/{Cargo.toml, src/lib.rs}`
- `crates/ristretto_wpilib_bridge/{Cargo.toml, src/lib.rs, src/env.rs,
src/marshal.rs}`
- `crates/runtime/src/component.rs` — register bridge
- `packages/bundling/src/catalog.ts` — add `wpilib` bundle kind
- `packages/bundling/src/commands/build-wpilib.ts` — new command (even
  if it just copies hand-staged jars for v1)
- `packages/execution/src/session.ts` — mount `/bundles/wpilib/`
  preopen; add wpilib classpath entries
- `web/tests/wpilib-timer.test.ts` — new
