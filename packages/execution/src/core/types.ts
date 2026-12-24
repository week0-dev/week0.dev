import type { SourceMap } from "@week0/vfs";
import type { ClasslibEntryMetadata } from "./classlib/entries";

export type { SourceMap };
export type { ClasslibEntryMetadata, ClassKind } from "./classlib/entries";

// WASI preopen filesystem tree. Authoritative definition lives in
// `@week0/bundling` (next to the tar/gunzip helpers that produce it);
// import + re-export so execution-internal files and external
// consumers keep importing `FsNode` from `@week0/execution` unchanged,
// while this file's `Preopen` type below can still name it.
import type { FsNode } from "@week0/bundling";
export type { FsNode };

export type CompiledClass = { name: string; bytes: Uint8Array };

export type Diagnostic = {
  readonly type: string;
  readonly severity: "error" | "warning" | "other";
  readonly message: string;
  readonly lineNumber: number;
  readonly columnNumber?: number;
  readonly fileName: string;
};

/** One mounted preopen: the extracted bundle tree, where it goes in the
 *  WASI virtual filesystem, and which jars inside it to append to the
 *  ristretto classpath. */
export type Preopen = {
  mountPath: string;
  classpath: string[];
  tree: FsNode;
};

export type Providers = {
  teavmWasm: () => Promise<Uint8Array | ArrayBuffer>;
  teavmSdk: () => Promise<Uint8Array | ArrayBuffer>;
  /**
   * `import()`able URLs for the JS glue that instantiates each wasm
   * artifact (blob: in the browser, file: in Node). Glue is generated
   * alongside its wasm, so a provider must source both from the same
   * build. URLs rather than modules so the manager worker can post them
   * to the inner worker.
   */
  teavmGlueUrl: () => Promise<string>;
  ristrettoGlueUrl: () => Promise<string>;
  /**
   * The exhaustive list of ristretto core wasm module names jco emits
   * for this build. Kept in sync with `RUNTIME_WASM_CORES` in
   * `packages/bundling/src/catalog.ts` and the `/api/bundles/runtime`
   * route's `VALID_FILES`; `publish-ristretto` validates the three
   * agree before upload. The outer worker uses this to pre-compile
   * every module once; jco then calls `ristrettoCore(name)` back for
   * each at instantiate time.
   */
  ristrettoCoreNames: readonly string[];
  ristrettoCore: (name: string) => Promise<WebAssembly.Module>;
  jdkPreopen: () => Promise<Preopen>;
  /**
   * Additional non-JDK bundles (practice-field, future vendor libs) to
   * mount in the WASI preopen tree and append to the classpath. Fetched
   * + parsed in parallel with the JDK; ordering of the returned array
   * is the order their jars appear on the classpath (dependencies
   * first). Omit (or return empty) for plain-Java sessions.
   */
  libraryPreopens?: () => Promise<readonly Preopen[]>;
};

export type PipelinePhase =
  "fetching-deps" | "deps-ready" | "compiling" | "running";

// Fine-grained sub-phases. Each is timed and emitted via onTiming - plus
// surfaced to the browser's performance timeline (performance.mark /
// performance.measure) so Firefox/Chrome DevTools' Performance tab lights
// them up next to the wasm frames. See packages/execution/README.md for
// how to attach a wasm profiler.
export type TimingPhase =
  | "jdk-fetch"
  | "library-fetch"
  | "teavm-wasm-load"
  | "teavm-sdk-load"
  | "teavm-instantiate"
  | "teavm-compile"
  | "ristretto-cores-fetch"
  | "ristretto-instantiate"
  | "vm-run"
  | "total";

export type Timing = { phase: TimingPhase; ms: number };

/** A typed event emitted by a Rust intrinsic on one of its WIT
 *  channels. Each `subsystem` (currently just `practice-field`) is
 *  a WIT interface; each `kind` is one function on that interface.
 *  Args are the function's scalar parameters, keyed by name.
 *
 *  Marshalling at the WIT boundary is done by jco for scalars, so no
 *  binary codec exists at this layer. Larger payloads (byte buffers)
 *  would land as `Uint8Array` in `args` and should be transferred via
 *  `postMessage`'s transferList on their way to the main thread. */
export type ChannelEvent = {
  subsystem: "practice-field";
  kind: "robot-spawned" | "robot-moved";
  args: Record<string, number>;
};

export type PipelineHooks = {
  onPhase?: (phase: PipelinePhase) => void;
  onLog?: (line: string) => void;
  onTiming?: (t: Timing) => void;
  /** Fires once per session init with the full set of class names
   *  reachable at compile time (internal format, e.g.
   *  `java/util/Scanner`). Scoped per-session - bundles don't change
   *  mid-session. Feeds the editor's symbol store for autocomplete. */
  onClasslibNames?: (names: readonly string[]) => void;
  /** Fires alongside `onClasslibNames` with per-class metadata
   *  (kind, modifiers, supertypes, raw generic signature). Richer
   *  walk; cheaper surface (`onClasslibNames`) is also fired so the
   *  store can light up autocomplete before metadata resolves. */
  onClasslibEntries?: (entries: readonly ClasslibEntryMetadata[]) => void;
  /** A Rust intrinsic emitted a typed channel event. The main
   *  thread reduces the stream into a subsystem-specific snapshot
   *  (e.g. `createPracticeFieldStore` in `@week0/practice-field`). */
  onChannelEvent?: (event: ChannelEvent) => void;
};

export type PipelineInput = {
  files: SourceMap;
  /** Hint for picking the main class when multiple top-level classes exist. */
  activeFile?: string;
};

// Classification of a run-stage failure. "wasm-trap" means the wasm
// instance crashed (unreachable executed, memory access out of bounds,
// division by zero, etc) - most often an OOM or a stack-busting
// recursion that outran ristretto's Java-stack check. "runtime-error"
// is a thrown exception that bubbled out of invoke_main without
// trapping the wasm. "unknown" is a catch-all.
export type RunFailureReason =
  "wasm-trap" | "likely-oom" | "runtime-error" | "stopped" | "unknown";

export type RunFailureDetails = {
  readonly reason: RunFailureReason;
  /** The ristretto / wasm error message, verbatim. */
  readonly message: string;
  /** Milliseconds from phase="running" start until the failure was observed. */
  readonly elapsedMs: number;
  /** JS-side stack trace if the underlying error carried one. */
  readonly stack?: string;
  /** Captured wasm trap, if we saw one through jco's onTrap. */
  readonly trap?: { name: string; message: string; stack?: string };
  /** Snapshot of wasm linear-memory usage at failure, if observable. */
  readonly memoryBytes?: number;
};

// --- worker protocol -------------------------------------------------
// Shared by the production code-runner worker and the dev profiler
// worker. Kept here (not in worker.ts) so main-thread consumers that
// only need the types don't have to pull in the WebWorker lib.

export type ExecutionRequest =
  | { type: "run"; files: SourceMap; activeFile?: string }
  | { type: "prefetch" }
  /** Compile-only: runs teavm on the current source set and posts
   *  `diagnostics` back. Does NOT invoke ristretto. Debounced by the
   *  editor on every edit so compile errors surface as Monaco markers
   *  without waiting for a Run click. */
  | { type: "compile"; files: SourceMap; activeFile?: string }
  /** Terminate the active run but keep cached byte sources + compiled
   *  Modules so the next run is still warm. Fires a `stopped` event. */
  | { type: "stop" }
  /** Discard everything (byte caches + Modules). Next run is fully cold. */
  | { type: "reset" }
  /** Deliver bytes to the running program's stdin. The guest is
   *  suspended in `read-stdin` under JSPI; pushing wakes it. */
  | { type: "stdin"; bytes: Uint8Array }
  /** Signal EOF so `Scanner.hasNextLine()` can return false. */
  | { type: "stdin-close" };

export type ExecutionEvent =
  | { type: "phase"; phase: PipelinePhase }
  | { type: "deps-ready" }
  | { type: "deps-progress"; received: number; total: number | null }
  | { type: "log"; message: string }
  | { type: "diagnostics"; diagnostics: Diagnostic[] }
  | { type: "timing"; timing: Timing }
  /** Periodic sample of wasm linear memory in bytes. Fires during
   *  `run`, roughly every 100 ms when the interpreter yields (JSPI). */
  | { type: "memory"; bytes: number }
  /** Response to a `stop` request - the active run was aborted. */
  | { type: "stopped" }
  /** The guest has asked for stdin for the first time this run. The
   *  main thread opens an Input panel in response; the host-side
   *  `read-stdin` promise is already pending. */
  | { type: "stdin-requested" }
  /** Compile succeeded. Carries the FQCN-ish internal names of every
   *  class the compiler emitted (internal format, no `.class`
   *  suffix). Emitted before `"running"` so autocomplete reflects
   *  the latest user classes even if the run then crashes. */
  | { type: "compiled"; classNames: readonly string[] }
  /** Session-init classlib dump: names-only, fast. Fires once per
   *  session. The editor's symbol store seeds autocomplete from
   *  this. */
  | { type: "classlib-names"; classNames: readonly string[] }
  /** Session-init classlib dump: per-class metadata. Fires alongside
   *  `classlib-names` (currently in the same tick; may become
   *  deferred). Powers hover / typedef rendering. */
  | { type: "classlib-entries"; entries: readonly ClasslibEntryMetadata[] }
  /** Forwarded `ChannelEvent` from a Rust intrinsic. Consumers route
   *  on `subsystem` to the matching domain store
   *  (`@week0/practice-field` for `"practice-field"`). */
  | { type: "channel-event"; event: ChannelEvent }
  | { type: "done"; ok: true; mainClass?: string }
  | {
      type: "error";
      stage: "fetch-deps" | "compile" | "run" | "pick-main" | "unknown";
      message: string;
      /** Present when `stage === "run"` with classification info. */
      failure?: RunFailureDetails;
    };

export type PipelineResult =
  | { ok: true; stdout: string; classes: CompiledClass[]; mainClass: string }
  | {
      ok: false;
      stage: "compile" | "pick-main";
      error: string;
      diagnostics?: Diagnostic[];
      stdout: string;
    }
  | {
      ok: false;
      stage: "run";
      error: string;
      stdout: string;
      failure: RunFailureDetails;
    };

/** Result of `Session.compile` - compile-only, no run. Used by
 *  compile-on-edit to drive Monaco markers without paying ristretto's
 *  per-run cost. Diagnostics (if any) are always included: on success
 *  as warnings/info, on failure as the error set that prevented
 *  classfile emission. */
export type CompileResult =
  | { ok: true; classes: CompiledClass[]; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] }
  | { ok: false; skipped: true };
