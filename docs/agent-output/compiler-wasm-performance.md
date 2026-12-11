# compiler wasm — perf & plumbing notes

Snapshot of what was changed and what's still slow. More findings than
optimizations; the actual latency wins are still owed.

## Numbers

Measured on native `wasmtime` via `crates/profile` with the `~/.ristretto` JDK
cache preopened on `$HOME`. Same wasm artifact the browser loads.

```
component compile   ~1.3s   (jit of the 8.7 MB component)
instantiate         ~0.5ms
ping                ~75µs
compile #1         15.76s   cold JDK + VM boot + javac
compile #2          5.98s   warm — but still re-creates the Compiler
compile #3          6.00s
```

Takeaway: even the "warm" path is 6s per compile, and the web's "forever" has
two independent causes stacked on top of that number.

## Changes that landed

### 1. Build gating — `crates/compiler/src/lib.rs`

`#![cfg(target_family = "wasm")]` at the crate root plus moving ristretto /
tokio / wit-bindgen under `[target.'cfg(target_family = "wasm")'...]`. Host
`cargo check` and rust-analyzer no longer try to build ristretto_vm. Added
`.zed/settings.json` pointing rust-analyzer at `wasm32-wasip2` with
`RUSTC_BOOTSTRAP=1` so the editor's check target matches the justfile.

### 2. Core module map — `web/src/lib/compiler.ts`

jco now emits `compiler.core.wasm`, `compiler.core2.wasm`, and
`compiler.core3.wasm` (main + preview1 adapter cores). The old map only knew
about `core.wasm`, which threw "unknown core module: compiler.core2.wasm" at
instantiation. All three are now mapped via Vite `?url` imports.

### 3. Structured tracing out of the wasm

- `wit`: new `interface host { log: func(message: string); }`, imported by the
  component world.
- Rust: install a one-shot `tracing-subscriber` with the JSON formatter and a
  `MakeWriter` that buffers per-event and calls `host::log(line)` on drop.
  Default filter `info,ristretto_vm=debug`, overridable with `RUST_LOG`.
- JS: `defaultLogHook` in `compiler.ts` parses each JSON line and dispatches
  into pino at the matching level, with `{target, ...fields}` as structured
  metadata. Non-JSON lines (javac `System.err.println`, panics) pass through as
  `info` with `{raw}`.
- Also hooks `@bytecodealliance/preview2-shim/cli`'s `_setStderr` / `_setStdout`
  so javac diagnostics (which go via `wasi:cli/stderr`, not through tracing) are
  captured in the same pipe.

### 4. Native profiling harness — `crates/profile`

Loads `target/wasm32-wasip2/release/compiler.wasm` via `wasmtime` with
`WasiCtx` + `WasiHttpCtx`, preopens `$HOME` so ristretto's `~/.ristretto` cache
is reachable, times engine init / component compile / instantiate / ping /
compile ×3. The source of the numbers above. `cargo run --release -p profile`.

## Known cost drivers (unaddressed)

### JDK fetch over `wasi:http`

ristretto's `version_class_loader` on `wasm32-wasip2` falls through to the
native path: check env vars, then `~/.ristretto/<os>-<arch>/<version>`, then
**download from Azul over `wasi:http`**. The browser's preview2 shim doesn't
serve outbound HTTP, so the first compile request hangs. No `RISTRETTO_JDK_HOME`
or equivalent is injected. This is the bulk of "forever" in the browser — the
native profile only completes because the preopen gives ristretto the cached JDK
on disk.

### Per-call VM rebuild — `crates/compiler/src/lib.rs::compile_async`

Each `compile` call does
`Compiler::new(ConfigurationBuilder::new().build()?).await?`. There is no global
instance. Even with the JDK available, the second compile takes ~6s because a
new `VM` + classloader + bridge initialization runs every time.

## Next

Ordered by payoff:

1. **Cache the `Compiler`.** One global `OnceCell<Mutex<Compiler>>` in the wasm
   module, reused across calls. First compile pays the ~16s cold boot;
   subsequent ones should drop well below 6s once javac stays warm.
2. **Ship the JDK.** Either bake a minimal Java 25 class library into the
   component, or sideload it as a blob and point ristretto at a preopened
   virtual FS via `RISTRETTO_JDK_HOME`. Without this, the browser cannot compile
   at all.
3. **Rich compile errors.** `ristretto_vm::CompilerError` is currently a bare
   enum (`CompilationFailed`, `InvalidArguments`, ...) with no diagnostics. The
   javac messages reach the host only via `System.err.println` from the bridge,
   and we now capture them, but they're unstructured. Upstreaming a diagnostic
   listener into the bridge would let us return structured
   `{line, column, message}` diagnostics in the wit `result<list<u8>, string>`
   error branch rather than scraping stderr.

## 2026-12-04 — status

- `#1` (cache compiler) is **moot** for our hot path: we never call ristretto's
  `compile()` since teavm handles javac. The per-click cost is `VM::new()`
  inside `run_classes_async`, dominated by `vm.initialize()` running every
  bootstrap class's `<clinit>` from scratch. Caching the whole VM across runs is
  the real fix, but it needs a ristretto API addition
  (`VM::from_parts(bootstrap_loader, config)` or a public mutator for
  `self.class_loader` + a way to invoke an arbitrary main class without baking
  it into the VM). Deferred.
- `#2` (ship JDK) **landed**: see `packages/bundling/src/commands/build-jdk.ts`
  — jlink with
  `--add-modules java.base,jdk.zipfs --strip-debug --no-man-pages --no-header-files`.
  Bundle is **7.6 MB gzipped / 24.7 MB uncompressed** (was ~50 MB / 140 MB).
  Pipeline test dropped from 33s → 19s. `--compress 2` breaks ristretto's jimage
  reader; keep it off.
- Also landed: `@week0/execution` Session API +
  `web/src/workers/code-runner.worker.ts` holding the session across messages,
  so the per-tab cost of fetching + instantiating teavm + ristretto is paid
  once.

## 2026-12-09 — teavm-javac at Java 25, WPILib on the compile classpath

Two big changes landed together:

- **teavm vendored + built locally** from `vendor/teavm-javac` (git submodule).
  `just build-teavm-wasm` runs Gradle inside the submodule, which downloads
  OpenJDK 25 langtools (pinned by SHA in the submodule's `gradle.properties`)
  and cross-compiles javac to WASM-GC. First build ~2m 20s cold (JDK download +
  Gradle); subsequent builds ~10s. The resulting teavm-javac accepts classfile
  69 (Java 25) natively, so we no longer need the stripper's version-downgrade
  hack for WPILib's classes. The old `mirror-teavm` command (fetched from
  `teavm.org/playground`) is gone; `upload-teavm` now publishes our local build
  to R2 under a pin tied to the submodule SHA.

- **WPILib runtime bundle**
  (`wpilib/wpilib-v2027.0.0-alpha-8-197-ge74d9b954-min1/bundle.tar.gz`, 1.3 MB
  gzipped) carries unmodified Java 25 jars (`wpiutil`, `wpimath`, `hal`,
  `wpilibj` — 933 classfiles total) straight from WPILib's own Gradle. The jars
  go to both ristretto (via the preopen tree at `/bundles/wpilib/`) AND
  teavm-javac (via `compiler.addJarFile(...)` on each classpath jar after
  `setSdk`). No separate compile-time artifact.

### teavm-compile cost of WPILib on the classpath

`pnpm --filter @week0/execution test:bench` warm medians, 3 iters each:

| workload    | no WPILib | +WPILib |  delta | relative |
| ----------- | --------: | ------: | -----: | -------: |
| hello       |     39 ms |   82 ms | +43 ms |    +111% |
| loops       |     35 ms |   86 ms | +51 ms |    +146% |
| classloader |     54 ms |  102 ms | +48 ms |     +89% |

Teavm-compile roughly doubles with WPILib present. The absolute cost (~50 ms
added per compile) comes from teavm-javac indexing 933 extra classfiles at
`addJarFile`-time; the proportional cost is high because these workloads are
small (3 synthetic Main.java sources). For a real lesson that imports
`org.wpilib.*` types the compile step necessarily traverses that index, so the
+50 ms is paid regardless.

Teavm-instantiate also goes up ~60 ms warm — the four extra `addJarFile` calls
parse jar bytes. One-time per session, so it's amortized.

Total warm session+run goes from ~370 ms (hello, no WPILib) to ~490 ms (hello,
WPILib) — the +120 ms covers both the extra `addJarFile` parse and the extra
classpath indexing. Comfortable for an IDE-paced edit/run loop; still the single
largest remaining opportunity if it ever becomes the bottleneck.

Toggle with `BENCH_WITH_WPILIB=0 pnpm --filter @week0/execution test:bench` to
re-measure the baseline.

### Cost of shipping our own teavm

Build time: ~2m 20s cold (Gradle + OpenJDK 25 langtools download), ~10s
subsequent. `vendor/teavm-javac` submodule is ~70 MB after the Gradle checkout;
`.gradle/` cache under the submodule reaches ~500 MB after the jdk25u download
lands. Per upstream bump: re-run `just build-teavm-wasm`

- `upload-teavm`. Any patches we carry (currently zero — tip-of-main already
  supports Java 25 via its pinned `jdk.revision`) live on our fork in git
  history, same shape as the one ristretto patch we carry.
