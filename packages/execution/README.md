# @week0/execution

Compile and run Java code via TeaVM (javac in wasm) + ristretto (Rust JVM
in wasm), with a Providers contract so the same pipeline runs in the
browser worker and under vitest browser mode.

Public surface (`src/index.ts`):

- `compileAndRun(input, providers, hooks?)` — orchestrate fetch → compile → run
- `Providers` — adapter contract for teavm/ristretto/JDK byte sources
- `PipelineHooks` with `onPhase`, `onLog`, `onTiming`
- `withTiming`, `withTimingSync` — timing helpers also exposed for callers

## Sub-phase timings

`onTiming({ phase, ms })` fires for each of:

```
jdk-fetch               # providers.jdkPreopen()
teavm-wasm-load         # providers.teavmWasm()
teavm-sdk-load          # providers.teavmSdk()
teavm-instantiate       # loadTeavm() + setSdk()
teavm-compile           # compiler.compile()
ristretto-cores-fetch   # the 3 WebAssembly.Module fetches
ristretto-instantiate   # jco-transpiled instantiate() end-to-end
vm-run                  # runtime.run(mainClass)
total                   # whole compileAndRun
```

Each phase also records a `performance.mark` / `performance.measure` pair
named `lr:exec:<phase>`. In a browser, these show up in DevTools →
Performance under Markers, lined up with the wasm frames.

## Profiling in Firefox

```
pnpm --filter week0-web test:bench --browser.headless=false
```

Vitest leaves the browser open on first run. Open DevTools → Performance,
start a recording, then (if needed) re-run the test from the vitest UI.
The `lr:exec:*` measures mark each phase boundary. For wasm function-level
samples, the native wasm frames appear in the normal Call Tree under
`<runtime.core.wasm>` / `<compiler.wasm>`. Chrome works too.

## Bench

`@week0/execution/bench` exports `runBench`, `formatMarkdown`, and
a canonical `WORKLOADS` corpus (hello / loops / classloader). The bench
needs preview2-shim's browser variant (Node resolves to the nodejs variant
which doesn't export `InMemoryFilesystemAdapter`), so the runner lives in
`web/tests/pipeline-bench.test.ts` and uses the same browser-mode vitest
config as `pipeline.test.ts`.

```
just bench-pipeline            # headless, writes markdown to stdout
pnpm --filter week0-web test:bench --browser.headless=false
```

Environment:

- `BENCH_WARMUP` — warmup iters (default 1)
- `BENCH_ITERS` — recorded iters (default 3)

Requires `web/.cache/bundles/jdk-<pin>.tar.gz` to exist (seed it by
running `just test-pipeline` or `pnpm dev` once with network).

## What this package deliberately does NOT do

The two heaviest costs — the ~1.3s wasm JIT per instantiation and the
~6s warm compile because ristretto's `Compiler::new()` runs on every
`run()` call — are both Rust-side and need a `OnceCell<Mutex<Compiler>>`
in `crates/runtime/`. See `docs/agent-output/compiler-wasm-performance.md`.
This package surfaces those costs via `ristretto-instantiate` and
`vm-run` so the next piece of work has concrete targets.
