// Persistent execution session: the long-lived cost of initialising
// teavm + ristretto + the JDK preopen is paid once; each session.run()
// only pays for compile + VM invocation.
//
// Reuses one TeavmCompiler, one instantiated ristretto Root, one
// WASIShim (with mutable per-run writers). Per-run state is gated
// behind closure captures that are swapped at the top of each run.

import { WASIShim } from "@bytecodealliance/preview2-shim/instantiation";
import {
  InMemoryFilesystemAdapter,
  createFilesystem,
} from "@bytecodealliance/preview2-shim/filesystem";
// Types only. The glue modules are imported at run time from the same
// bundle sha as their wasm (see `Providers.teavmGlueUrl`); a value
// import here would bake one build's glue into the app bundle.
import type * as RistrettoGlue from "@week0/runtime";
import type { Root as RistrettoRoot } from "@week0/runtime";
import type * as TeavmGlue from "@week0/teavm-compiler/compiler.wasm-runtime.js";
import { withTiming, withTimingSync } from "./timings";
import { lineBufferedStream } from "./pipeline-internals";
import type {
  ChannelEvent,
  CompiledClass,
  CompileResult,
  Diagnostic,
  FsNode,
  PipelineHooks,
  PipelineInput,
  PipelineResult,
  Providers,
  RunFailureDetails,
  SourceMap,
} from "./types";

import { classifyRunFailure } from "./classify";
import { gunzip } from "@week0/bundling";
import { extractClasslibNames } from "./classlib/names";
import { extractClasslibEntries } from "./classlib/entries";

export type Session = {
  run(input: PipelineInput, hooks?: PipelineHooks): Promise<PipelineResult>;
  /** Compile-only: runs teavm on `input.files` and returns diagnostics
   *  + emitted classfiles. Does not invoke ristretto. Returns
   *  `{ ok: false, skipped: true }` if the session is busy with a
   *  concurrent run or compile - the caller is expected to send
   *  another compile on the next debounced edit. */
  compile(input: PipelineInput, hooks?: PipelineHooks): Promise<CompileResult>;
  /** Discard the session. Instances become unusable after this. */
  dispose(): void;
  /**
   * The wasm linear memory used by the ristretto instance, captured
   * from the core module's `memory` export at instantiate time.
   * `undefined` if the memory export wasn't reachable - in practice
   * always present for our ristretto build; defensive against jco
   * output changes.
   */
  getMemory(): WebAssembly.Memory | undefined;
  /**
   * Enqueue bytes for the running program's stdin. Wakes up a pending
   * `read-stdin` host call if one is suspended under JSPI.
   */
  pushStdin(bytes: Uint8Array): void;
  /** Mark stdin as closed - the next `read-stdin` resolves to empty (EOF). */
  closeStdin(): void;
  /**
   * Called by the runtime the first time the guest reads stdin this run.
   * The main thread uses it to open an Input panel.
   */
  onStdinRequested(cb: () => void): void;
};

export type CreateSessionOptions = {
  providers: Providers;
  /**
   * Fires during init for jdk-fetch, teavm-* and ristretto-* phases.
   * Does NOT fire again on per-run calls - pass per-run hooks to
   * `session.run` for compile + vm-run timings.
   */
  hooks?: PipelineHooks;
};

type TeavmCompiler = {
  setSdk(content: Int8Array): void;
  /** Add a jar file to the compile classpath. Used for library bundles
   *  (practice-field + future vendor libs) whose packages aren't in the
   *  stdlib SDK blob. Bytes are the raw jar bytes. */
  addJarFile(content: Int8Array): void;
  clearSourceFiles(): void;
  clearInputClassFiles(): void;
  clearOutputFiles(): void;
  addSourceFile(name: string, content: string): void;
  onDiagnostic(cb: (d: Diagnostic) => void): unknown;
  compile(): boolean;
  listOutputFiles(): string[];
  getOutputFile(name: string): Int8Array | null;
};

function pickMainClass(
  classes: CompiledClass[],
  activeFile?: string,
): string | null {
  const outers = classes.filter(
    (c) => c.name.endsWith(".class") && !c.name.includes("$"),
  );
  const firstOuter = outers[0];
  if (!firstOuter) return null;
  const toFqcn = (name: string) =>
    name.replace(/\.class$/, "").replace(/\//g, ".");
  const simpleName = (fqcn: string): string =>
    fqcn.includes(".") ? fqcn.slice(fqcn.lastIndexOf(".") + 1) : fqcn;

  if (activeFile) {
    const baseName = activeFile.replace(/.*\//, "").replace(/\.java$/, "");
    const match = outers.find((c) => simpleName(toFqcn(c.name)) === baseName);
    if (match) return toFqcn(match.name);
  }
  const mainMatch = outers.find((c) => simpleName(toFqcn(c.name)) === "Main");
  if (mainMatch) return toFqcn(mainMatch.name);
  return toFqcn(firstOuter.name);
}

export async function createSession(
  opts: CreateSessionOptions,
): Promise<Session> {
  const { providers, hooks: initHooks } = opts;

  // Fetch everything we can in parallel. `libraryPreopens` is optional
  // - a plain-Java session has no extra bundles; a practice-field
  // session returns one. Timed under the jdk-fetch phase since it's
  // structurally the same work (fetch tarball, gunzip, parse tar, build
  // FsNode tree) and lives on the same critical path.
  const [wasmBytes, sdkBytes, jdk, libraries] = await Promise.all([
    withTiming(initHooks, "teavm-wasm-load", () => providers.teavmWasm()),
    withTiming(initHooks, "teavm-sdk-load", () => providers.teavmSdk()),
    withTiming(initHooks, "jdk-fetch", () => providers.jdkPreopen()),
    withTiming(initHooks, "library-fetch", async () =>
      providers.libraryPreopens ? providers.libraryPreopens() : [],
    ),
  ]);

  // Kick off the classlib walk BEFORE teavm instantiate so the editor
  // can populate autocomplete while the slow wasm instantiate runs in
  // parallel. Fire-and-forget: we don't block the rest of init on it.
  // We gunzip a second time (teavm's setSdk also gunzips internally) -
  // cheap compared to wasm instantiate, avoids reaching into teavm's
  // internals.
  if (initHooks?.onClasslibNames || initHooks?.onClasslibEntries) {
    void (async () => {
      try {
        const sdkBuf =
          sdkBytes instanceof Uint8Array ? sdkBytes : new Uint8Array(sdkBytes);
        const unpacked = await gunzip(sdkBuf);
        if (initHooks.onClasslibNames) {
          initHooks.onClasslibNames(extractClasslibNames(unpacked));
        }
        if (initHooks.onClasslibEntries) {
          initHooks.onClasslibEntries(extractClasslibEntries(unpacked));
        }
      } catch {
        // Non-fatal - autocomplete just stays empty for the session.
      }
    })();
  }

  // Pre-extract library jar bytes from each library preopen's tree
  // for teavm-javac. The classpath paths look like
  // `/bundles/practice-field/practice-field.jar` - strip the mountPath
  // prefix to walk the subtree, then descend by path segment to the
  // leaf `source` node.
  const libraryJars: Uint8Array[] = [];
  for (const lib of libraries) {
    for (const classpathEntry of lib.classpath) {
      if (!classpathEntry.startsWith(lib.mountPath + "/")) {
        throw new Error(
          `library classpath entry ${classpathEntry} is not under mountPath ${lib.mountPath}`,
        );
      }
      const relative = classpathEntry.slice(lib.mountPath.length + 1);
      const segments = relative.split("/");
      let node: FsNode | undefined = lib.tree;
      for (const segment of segments) {
        if (!node || !("dir" in node)) {
          node = undefined;
          break;
        }
        node = node.dir[segment];
      }
      if (!node || !("source" in node)) {
        const topLevel =
          lib.tree && "dir" in lib.tree
            ? Object.keys(lib.tree.dir).join(", ")
            : "(not a dir)";
        throw new Error(
          `library jar not found in preopen: ${classpathEntry}; mountPath=${lib.mountPath}; top-level=${topLevel}`,
        );
      }
      libraryJars.push(node.source);
    }
  }

  // Boot teavm once. The compiler object is stateful (addSourceFile
  // accumulates), but clearSourceFiles / clearInputClassFiles / clearOutputFiles
  // resets it between runs - the existing pipeline already called those.
  const compiler = (await withTiming(
    initHooks,
    "teavm-instantiate",
    async () => {
      const glue: typeof TeavmGlue = await import(
        /* @vite-ignore */ await providers.teavmGlueUrl()
      );
      const teavm = await glue.load(wasmBytes);
      const c = teavm.exports.createCompiler();
      const sdk =
        sdkBytes instanceof Uint8Array ? sdkBytes : new Uint8Array(sdkBytes);
      c.setSdk(new Int8Array(sdk.buffer, sdk.byteOffset, sdk.byteLength));
      // Library jars (practice-field + any future vendor libs) go on the
      // compile classpath AFTER setSdk. The same bytes already went to
      // ristretto via the preopen; this is the compile-time side of the
      // split.
      for (const jar of libraryJars) {
        c.addJarFile(new Int8Array(jar.buffer, jar.byteOffset, jar.byteLength));
      }
      return c;
    },
  )) as TeavmCompiler;

  // One diagnostic listener for the lifetime of the session. Each run
  // swaps in its own array via `currentDiagnostics`; the listener is a
  // no-op outside a run.
  let currentDiagnostics: Diagnostic[] | null = null;
  compiler.onDiagnostic((d) => {
    if (currentDiagnostics) {
      currentDiagnostics.push({
        type: d.type,
        severity: d.severity,
        message: d.message,
        lineNumber: d.lineNumber,
        columnNumber: d.columnNumber,
        fileName: d.fileName,
      });
    }
  });

  // Build the WASIShim once. The stdout/stderr writers route through a
  // mutable `currentLog` closure so each run can collect its own lines.
  let currentLog: (line: string) => void = () => {};
  // Per-run forwarder for intrinsic channel events (currently just
  // practice-field). Swapped at the top of `session.run` and reset to a
  // no-op afterwards so events emitted outside a run (shouldn't happen,
  // but defensive) are dropped rather than leaked to a stale hook.
  let currentChannelEvent: (event: ChannelEvent) => void = () => {};
  const preopens: Record<string, FsNode> = { [jdk.mountPath]: jdk.tree };
  for (const lib of libraries) {
    if (preopens[lib.mountPath]) {
      throw new Error(`library preopen mountPath collision: ${lib.mountPath}`);
    }
    preopens[lib.mountPath] = lib.tree;
  }
  // JDK's classpath is empty (bootstrap classloader reads lib/modules);
  // library bundles contribute jars in declaration order (deps first).
  const fullClasspath = [
    ...jdk.classpath,
    ...libraries.flatMap((lib) => lib.classpath),
  ];
  const filesystem = createFilesystem({
    adapter: new InMemoryFilesystemAdapter(),
    preopens,
  });
  const shim = new WASIShim({
    filesystem,
    stdout: lineBufferedStream((line) => currentLog(line)),
    stderr: lineBufferedStream((line) => currentLog(line)),
  } as never);

  // Instantiate ristretto once. The core module fetches are accounted
  // for separately so we can see how much of the init was the cold
  // module download vs. jco linking.
  let coresMs = 0;
  const timedCore = async (name: string) => {
    const t = performance.now();
    const mod = await providers.ristrettoCore(name);
    coresMs += performance.now() - t;
    return mod;
  };

  // Line buffer for user stdout/stderr chunks arriving from
  // host::stdout / host::stderr. Chunks may or may not end on a
  // newline; hold the partial tail until the next chunk completes it,
  // and flush it at end-of-run via `flushUserBytes`.
  let userPending = "";
  const writeUserBytes = (chunk: string): void => {
    if (!chunk) return;
    userPending += chunk;
    let nl: number;
    while ((nl = userPending.indexOf("\n")) !== -1) {
      let line = userPending.slice(0, nl);
      userPending = userPending.slice(nl + 1);
      if (line.endsWith("\r")) line = line.slice(0, -1);
      currentLog(line);
    }
  };
  const flushUserBytes = (): void => {
    if (userPending) {
      currentLog(userPending);
      userPending = "";
    }
  };

  // Stdin queue: bytes pushed from the host (via `session.pushStdin`)
  // awaiting pickup by the guest's suspended `read-stdin`. When the
  // guest asks and the queue is empty, we park a pending resolver;
  // the next push (or `closeStdin`) fulfills it. One pending resolver
  // at a time - ristretto's wasm is single-threaded.
  let stdinQueue: Uint8Array[] = [];
  let stdinPending: ((bytes: Uint8Array) => void) | null = null;
  let stdinClosed = false;
  let stdinRequestedFired = false;
  let onStdinRequestedCb: (() => void) | null = null;
  const resetStdin = (): void => {
    stdinQueue = [];
    // If a pending read is left over from a prior run (shouldn't
    // normally happen - JSPI cancels on trap, dispose clears the
    // instance), resolve it to EOF so we don't leak the promise.
    stdinPending?.(new Uint8Array(0));
    stdinPending = null;
    stdinClosed = false;
    stdinRequestedFired = false;
  };
  const drainStdinChunk = (max: number): Uint8Array => {
    const head = stdinQueue[0];
    if (!head) return new Uint8Array(0);
    if (head.byteLength <= max) {
      stdinQueue.shift();
      return head;
    }
    const slice = head.subarray(0, max);
    stdinQueue[0] = head.subarray(max);
    // Copy out because the guest will lower the Uint8Array into wasm
    // memory and we don't want the subarray's .buffer kept alive
    // through that path.
    return new Uint8Array(slice);
  };

  // Most recent trap the ristretto wasm instance raised. jco calls
  // `onTrap` with the WebAssembly.RuntimeError - grabbing it here lets
  // us attach the trap to the run-stage error even when the caller's
  // `runtime.run()` throws a generic "instance trapped" that drops the
  // original.
  let lastTrap: { name: string; message: string; stack?: string } | undefined;

  // Capture the wasm linear memory on the way through jco's
  // instantiateCore so callers can observe heap growth. Only the first
  // core module exports `memory`; secondaries (preview1 adapters) don't.
  let capturedMemory: WebAssembly.Memory | undefined;
  const captureCore = async (
    module: WebAssembly.Module,
    imports?: WebAssembly.Imports,
  ): Promise<WebAssembly.Instance> => {
    const instance = await WebAssembly.instantiate(module, imports);
    const exported = instance.exports["memory"];
    if (!capturedMemory && exported instanceof WebAssembly.Memory) {
      capturedMemory = exported;
    }
    return instance;
  };

  const runtime: RistrettoRoot = await withTiming(
    initHooks,
    "ristretto-instantiate",
    async () => {
      const glue: typeof RistrettoGlue = await import(
        /* @vite-ignore */ await providers.ristrettoGlueUrl()
      );
      return glue.instantiate(
        timedCore as never,
        {
          ...shim.getImportObject(),
          "learnrobotics:runtime/host": {
            // Tracing / panic text - line-split + strip JSON before
            // treating as stdout. The old WASI path wrote these here
            // too; keep the filter so pino diagnostics don't pollute
            // program output.
            log: (line: string) => currentLog(line),
            // User program stdout written directly from
            // `java.io.FileOutputStream.writeBytes` via the
            // ConfigurationBuilder::stdout writer in the component.
            // Chunks arrive as the PrintStream flushes - typically
            // one chunk per println - so run them through the same
            // line splitter the WASI path used.
            stdout: (chunk: string) => {
              writeUserBytes(chunk);
            },
            stderr: (chunk: string) => {
              writeUserBytes(chunk);
            },
            stdinRequested: () => {
              if (stdinRequestedFired) return;
              stdinRequestedFired = true;
              onStdinRequestedCb?.();
            },
            // Async host import - jco's `asyncImports` build flag
            // threads the Promise through JSPI so the guest suspends
            // until it resolves. Returning an empty Uint8Array signals
            // EOF, which the Rust `HostStdin::read` turns into
            // `Ok(0)` and Scanner / System.in interpret as end-of-stream.
            readStdin: (max: number): Promise<Uint8Array> => {
              if (stdinQueue.length > 0) {
                return Promise.resolve(drainStdinChunk(max));
              }
              if (stdinClosed) {
                return Promise.resolve(new Uint8Array(0));
              }
              return new Promise<Uint8Array>((resolve) => {
                stdinPending = (bytes) => {
                  stdinPending = null;
                  if (bytes.byteLength <= max) {
                    resolve(bytes);
                    return;
                  }
                  const head = bytes.subarray(0, max);
                  const tail = bytes.subarray(max);
                  stdinQueue.unshift(new Uint8Array(tail));
                  resolve(new Uint8Array(head));
                };
              });
            },
          },
          // Typed channel events emitted by the practice-field Rust
          // intrinsics. Each function here is one channel; the body
          // is a trivial forward to the per-run hook. No drawing,
          // no state - this file runs in a worker.
          "learnrobotics:runtime/practice-field": {
            robotSpawned: (id: number, kind: number, x: number, y: number) => {
              currentChannelEvent({
                subsystem: "practice-field",
                kind: "robot-spawned",
                args: { id, kind, x, y },
              });
            },
            robotMoved: (id: number, x: number, y: number, heading: number) => {
              currentChannelEvent({
                subsystem: "practice-field",
                kind: "robot-moved",
                args: { id, x, y, heading },
              });
            },
          },
        } as never,
        captureCore as never,
        {
          onTrap: (err: Error) => {
            lastTrap = {
              name: err.name,
              message: err.message,
              stack: err.stack,
            };
          },
        } as never,
      ) as RistrettoRoot | Promise<RistrettoRoot>;
    },
  );
  initHooks?.onTiming?.({ phase: "ristretto-cores-fetch", ms: coresMs });

  let disposed = false;
  // Shared mutex between `run` and `compile` - both drive the same
  // teavm compiler object, which is stateful across its
  // clear/add/compile/listOutputFiles API. Overlapping calls would
  // trash the compiler's input set mid-walk.
  let busy = false;

  /** Run the teavm compile step on `input.files`. Shared between
   *  `run` (which then invokes ristretto) and `compile` (which
   *  returns here). Assumes the caller holds `busy`. */
  function runCompile(
    input: PipelineInput,
    hooks: PipelineHooks | undefined,
  ):
    | { ok: true; classes: CompiledClass[]; diagnostics: Diagnostic[] }
    | {
        ok: false;
        diagnostics: Diagnostic[];
      } {
    const javaEntries = Object.entries(input.files).filter(([n]) =>
      n.endsWith(".java"),
    );
    if (javaEntries.length === 0) {
      return { ok: false, diagnostics: [] };
    }
    const diagnostics: Diagnostic[] = [];
    currentDiagnostics = diagnostics;
    let compileOk = false;
    try {
      compileOk = withTimingSync(hooks, "teavm-compile", () => {
        compiler.clearSourceFiles();
        compiler.clearInputClassFiles();
        compiler.clearOutputFiles();
        // clearInputClassFiles drops jars added via addJarFile too, so
        // library classpath has to be re-pushed every compile. These are
        // the same `libraryJars` captured at session init - the bytes
        // are stable across runs.
        for (const jar of libraryJars) {
          compiler.addJarFile(
            new Int8Array(jar.buffer, jar.byteOffset, jar.byteLength),
          );
        }
        for (const [name, content] of javaEntries) {
          compiler.addSourceFile(name, content);
        }
        return compiler.compile();
      });
    } finally {
      currentDiagnostics = null;
    }
    if (!compileOk) return { ok: false, diagnostics };
    const classes: CompiledClass[] = compiler.listOutputFiles().map((name) => {
      const bytes = compiler.getOutputFile(name);
      if (!bytes)
        throw new Error(`teavm listed ${name} but getOutputFile returned null`);
      return {
        name,
        bytes: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      };
    });
    return { ok: true, classes, diagnostics };
  }

  return {
    async compile(input, hooks) {
      if (disposed) throw new Error("session disposed");
      if (busy) return { ok: false, skipped: true };
      busy = true;
      try {
        const result = runCompile(input, hooks);
        if (result.ok) {
          return {
            ok: true,
            classes: result.classes,
            diagnostics: result.diagnostics,
          };
        }
        return { ok: false, diagnostics: result.diagnostics };
      } finally {
        busy = false;
      }
    },
    async run(input, hooks) {
      if (disposed) throw new Error("session disposed");
      if (busy) throw new Error("session busy");
      busy = true;
      const totalStart = performance.now();
      try {
        hooks?.onPhase?.("compiling");
        const compileResult = runCompile(input, hooks);
        if (!compileResult.ok) {
          const error =
            compileResult.diagnostics
              .map(
                (d) =>
                  `${d.fileName}:${d.lineNumber}${d.columnNumber ? ":" + d.columnNumber : ""} ${d.severity}: ${d.message}`,
              )
              .join("\n") ||
            (Object.keys(input.files).filter((n) => n.endsWith(".java"))
              .length === 0
              ? "no .java sources to compile"
              : "compile failed (no diagnostics)");
          return {
            ok: false,
            stage: "compile",
            error,
            diagnostics: compileResult.diagnostics,
            stdout: "",
          };
        }
        const classes = compileResult.classes;
        const diagnostics = compileResult.diagnostics;

        const mainClass = pickMainClass(classes, input.activeFile);
        if (!mainClass) {
          return {
            ok: false,
            stage: "pick-main",
            error:
              "compile ok, but could not find a .class to run. Output: " +
              classes.map((c) => c.name).join(", "),
            stdout: "",
          };
        }

        hooks?.onPhase?.("running");
        // Fresh stdin state for this run - drop leftover bytes and
        // the one-shot `stdin-requested` flag from any prior run.
        resetStdin();
        const stdoutLines: string[] = [];
        currentLog = (line: string) => {
          // Rust tracing-subscriber emits JSON log lines; those are
          // internal diagnostics, not program stdout. Keep the rest.
          if (line.startsWith("{") && line.includes('"level"')) return;
          stdoutLines.push(line);
          hooks?.onLog?.(line);
        };
        currentChannelEvent = (event) => hooks?.onChannelEvent?.(event);

        // Clear any trap captured by a previous run so classification
        // doesn't attribute it to this one.
        lastTrap = undefined;
        const runStart = performance.now();
        try {
          await withTiming(hooks, "vm-run", () =>
            runtime.run(
              jdk.mountPath,
              fullClasspath,
              classes.map((c) => [c.name, c.bytes] as [string, Uint8Array]),
              mainClass,
            ),
          );
        } catch (err) {
          const elapsedMs = performance.now() - runStart;
          const trap = lastTrap;
          const failure: RunFailureDetails = {
            reason: classifyRunFailure(err, trap),
            message: err instanceof Error ? err.message : String(err),
            elapsedMs,
            stack: err instanceof Error ? err.stack : undefined,
            trap,
          };
          return {
            ok: false,
            stage: "run",
            error: failure.message,
            stdout: stdoutLines.join("\n"),
            failure,
          };
        } finally {
          flushUserBytes();
          currentLog = () => {};
          currentChannelEvent = () => {};
        }

        return {
          ok: true,
          stdout: stdoutLines.join("\n"),
          classes,
          mainClass,
        };
      } finally {
        busy = false;
        hooks?.onTiming?.({
          phase: "total",
          ms: performance.now() - totalStart,
        });
      }
    },
    dispose() {
      disposed = true;
      currentLog = () => {};
      currentDiagnostics = null;
      // Drop any suspended read so its Promise doesn't leak past dispose.
      stdinPending?.(new Uint8Array(0));
      stdinPending = null;
    },
    getMemory() {
      return capturedMemory;
    },
    pushStdin(bytes) {
      if (bytes.byteLength === 0) return;
      // Copy - the inbound Uint8Array may be a view over a buffer the
      // caller will reuse (postMessage transfer notwithstanding, main
      // → inner worker is a copy today).
      const copy = new Uint8Array(bytes);
      if (stdinPending) {
        stdinPending(copy);
        return;
      }
      stdinQueue.push(copy);
    },
    closeStdin() {
      stdinClosed = true;
      if (stdinPending) {
        stdinPending(new Uint8Array(0));
      }
    },
    onStdinRequested(cb) {
      onStdinRequestedCb = cb;
    },
  };
}
