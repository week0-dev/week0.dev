# Java tooling — compile, run, understand

Unified plan narrative across two per-phase series:

- [`compile-pipeline/`](compile-pipeline/README.md) — **bytes**: how
  Java source resolves + what the editor knows about that resolution.
- [`wpilib-sim/`](wpilib-sim/README.md) — **semantics**: how those
  bytes execute as a simulated robot.

They share one abstraction (`Bundle`) and two integration points (the
in-browser compiler's classpath; ristretto's classload + intrinsic
dispatch). They have **different concerns, different lifecycles, and
different ownership** — this doc names those differences explicitly so
work in one series doesn't make surprising assumptions about the other.

The per-phase docs stay authoritative for execution detail. This
super-doc is the entry point for someone encountering the stack cold,
plus the place where cross-series ordering + integration gets stated.

## Phase order (unified)

Ordering reflects dependency and risk, not series. **Symbol store
floats to the front** because it's decoupled from everything else and
unlocks Monaco autocomplete today; nothing else is on its critical
path.

| #   | Phase                                                                  | Series           | Deps | Status  |
| --- | ---------------------------------------------------------------------- | ---------------- | ---- | ------- |
| 1   | Symbol store (Monaco autocomplete)                                     | compile-pipeline | —    | written |
| 2   | Multi-source compile classpath (Bundle API + Corretto classlib)        | compile-pipeline | —    | written |
| 3   | allwpilib submodule + HAL bridge scaffold                              | wpilib-sim       | 2    | written |
| 4   | Virtual time                                                           | wpilib-sim       | 3    | written |
| 5   | Sim engine foundations                                                 | wpilib-sim       | 4    | written |
| 6   | Wheel friction model                                                   | wpilib-sim       | 5    | written |
| 7   | Drivetrains                                                            | wpilib-sim       | 6    | written |
| 8   | Hardware mapping (`hardware.json`)                                     | wpilib-sim       | 3, 7 | written |
| 9+  | End-effector, scoring, replay, levels, inputs, deploy VFS, vendor libs | wpilib-sim       | —    | tbd     |

Phases 1 and 2 can land in either order against today's code. Phase 2
materially widens what phase 1 indexes (Corretto > TeaVM's trimmed
classlib — Scanner, all of `java.util.*`, etc.). Phases 3+ depend on
phase 2 — WPILib arrives as a second Bundle, and that requires the
Bundle abstraction to exist.

## Shared abstraction: `Bundle`

Defined in `compile-pipeline/02-multi-source-classpath.md`. Every
dependency — JDK, WPILib, REVLib, Phoenix 6 — is a `Bundle`
contributing:

- `classlibFragment` — bytes appended to the teavm-javac compile
  classlib (optional; some bundles could be runtime-only).
- `preopen` — files mounted into the WASI filesystem ristretto sees
  (optional; some bundles could be compile-only).
- `classpath` — bootstrap classpath entries (optional).

WPILib (wpilib-sim phase 3) adds **nothing structural** to Bundle. It's
just _another entry in the bundles list_ when the session is a CodeSim
session. The "build build-wpilib" step from wpilib-sim phase 3's
integration verification is exactly a Bundle build, same shape as
`build-jdk` from compile-pipeline phase 2.

## Where the series differ

### Concern

- **compile-pipeline** cares about **what classes exist and how the
  compiler/editor know about them.** Byte-level: TLV blobs, classfile
  stripping, TLV name walking. No runtime semantics.
- **wpilib-sim** cares about **what happens when Java bytecode runs
  against WPILib-shaped APIs.** Semantic-level: HAL intrinsics bridging
  to Rust sim state, virtual time, physics stepping, hardware mapping.

### Lifecycle

- **compile-pipeline** artifacts live at **build time** (bundling CLI
  produces classlib + preopen tarballs) and **session-init time**
  (`Bundle.materialize()` → classlib concat → preopen merge). Nothing
  runs per-tick.
- **wpilib-sim** artifacts live at **VM-boot time** (intrinsic
  registration in `crates/runtime/src/component.rs`) and **per-tick**
  (sim state updates, physics step). Native implementations are baked
  into the shipped ristretto wasm, not loaded per-Bundle.

### Ownership

- **compile-pipeline** touches `@week0/execution`,
  `@week0/editor`, `@week0/bundling`. No Rust crates.
- **wpilib-sim** touches `crates/wpilib_hal`, `crates/wpilib_sim`,
  `crates/ristretto_wpilib_bridge`, `crates/runtime`, plus a new
  `packages/sim-three/` for rendering and extensions to
  `@week0/execution` for the sim-worker opt-in.

### Native code

- **compile-pipeline** has **no native code concern.** Bundles contain
  only bytes (classfiles + jars + jmods).
- **wpilib-sim** **requires native Rust** behind every WPILib JNI
  native. These natives are compiled into ristretto's wasm module
  (`wasm32-wasip2` disallows dlopen — see wpilib-sim overview
  lines 85-104). Adding natives = rebuilding ristretto = bumping its
  pin. **Natives are NOT a Bundle slot.** They're always-registered on
  the shipped ristretto; inert unless the Java code that calls them is
  on the classpath.

### Student-facing surface

- **compile-pipeline** affects what students **type**: completion
  items, diagnostics ("class not found"), compile errors.
- **wpilib-sim** affects what students **see running**: the 3D
  viewport, physics, score, replay scrubbing, input panels.

### Determinism contract

- **compile-pipeline** has none. Compilation is pure byte-munging;
  result is deterministic by construction.
- **wpilib-sim** commits to **pixel-for-pixel replay determinism** (f64
  physics + seeded RNG + fixed step; see wpilib-sim overview
  lines 106-123). This leaks into the compile side in exactly one way:
  virtual time (`Timer.getFPGATimestamp`) returns a deterministic
  value. The Java API doesn't change; the native implementation does.

## Integration points worth naming

### Classpath

The compile-pipeline Bundle contributes compile-side + runtime-side
classpath entries. wpilib-sim phase 3's "add `wpilibj.jar` to
classpath" is exactly this — once phase 2 lands, there's one canonical
place to plug it in. Before phase 2, wpilib-sim phase 3's integration
verification _cannot work_ (javac can't resolve
`edu.wpi.first.wpilibj.Timer`); this gap is called out in
compile-pipeline/02-multi-source-classpath.md and restated here.

### Symbol store

The symbol store (phase 1) will surface **every class** on the compile
classpath, regardless of which Bundle supplied it. WPILib classes
automatically appear in autocomplete the moment WPILib's Bundle is in
the session's bundles list. No wiring from wpilib-sim phase 3 needed.
Phase 1 shipping against today's TeaVM classlib means autocomplete
lands before phase 2; when phase 2 replaces the classlib source, phase
1 picks up the new class names for free.

### Intrinsic registration

wpilib-sim phase 3 adds `ristretto_wpilib_bridge::register()` to
`crates/runtime/src/component.rs`. This is **ristretto-side** (wasm
baked at build), **not** execution-package-side (JS). The
compile-pipeline Bundle abstraction has no view into this. If a Bundle
declares classes whose natives aren't registered in ristretto, the
Java code compiles but fails at classload / method resolution — a
failure mode that's structurally separate from Bundle misconfiguration.

## Open architectural questions this fold surfaces

1. **How do we detect "Bundle declares natives ristretto doesn't
   have"?** Today: runtime `UnsatisfiedLinkError`. Better: a build-time
   check that every WPILib Bundle's native-method-declarations have a
   matching `Java_*` symbol in the ristretto build. Doable in
   `packages/bundling` once WPILib lands.
2. **Where does the sim worker get instantiated?** wpilib-sim phase 3+
   mentions "session worker spawns sim worker on visualizer open."
   This belongs in `@week0/execution`'s Session API — a new
   `session.openVisualizer()` or similar. Not scoped in either series
   today; noted for when wpilib-sim phase 3 is revisited.
3. **Is `hardware.json` a Bundle concern or a session option?**
   wpilib-sim phase 8 says `hardware.json` lives in `/deploy/`
   (student-editable VFS). That's session state, not Bundle state —
   the same WPILib Bundle supports many hardware maps. Confirmed:
   Bundle = immutable classlib + preopen; hardware map = mutable
   per-session file, mounted separately.
4. **Can a Bundle be loaded mid-session?** No. Bundles materialize at
   session init; the composed classlib is passed to `teavm.setSdk`
   once. Changing bundles requires `dispose()` + new session. This
   limits future "install REVLib from the editor" UX but keeps the
   pipeline simple.

## What this unified doc does NOT change

- **No merging of folders.** `compile-pipeline/` and `wpilib-sim/`
  stay separate directories; this super-doc references them.
- **No rewriting of wpilib-sim phase docs.** This doc states the
  cross-series relationship; the phase docs stay authoritative for
  execution detail. If wpilib-sim phase 3 ever needs to say "Bundle
  shape" by name, that edit belongs in that doc's own revision.
- **No new code commitments.** Every code change still lives behind a
  specific phase in a specific series.
