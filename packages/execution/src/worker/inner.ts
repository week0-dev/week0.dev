/// <reference lib="webworker" />
// Nested worker: holds the live ristretto instance, teavm compiler,
// WASIShim, and JDK preopen. Spawned by the outer worker so that
// `innerWorker.terminate()` can kill a long-running Java program
// without evicting the outer's byte caches + compiled Modules.
//
// Isolated from any provider wiring - the outer sends all byte sources
// through the `init` message as pre-materialised values (ArrayBuffers
// for teavm, pre-compiled WebAssembly.Modules for ristretto, an already
// parsed FsNode tree for the JDK). First-run cost is the same; stop +
// restart cost is dramatically lower than a full cold session because
// nothing refetches or recompiles.

import { createSession, type Session } from "../core/session";
import type {
  ExecutionEvent,
  FsNode,
  PipelineHooks,
  PipelineResult,
  Preopen,
  Providers,
} from "../core/types";

type InnerIn =
  | {
      type: "init";
      teavmWasm: ArrayBuffer;
      teavmSdk: ArrayBuffer;
      ristrettoModules: Record<string, WebAssembly.Module>;
      jdk: { mountPath: string; classpath: string[]; tree: FsNode };
      libraries: readonly Preopen[];
    }
  | { type: "run"; files: Record<string, string>; activeFile?: string }
  | { type: "compile"; files: Record<string, string>; activeFile?: string }
  | { type: "stdin"; bytes: Uint8Array }
  | { type: "stdin-close" };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const post = (event: ExecutionEvent) => ctx.postMessage(event);

let session: Session | undefined;
let sessionPromise: Promise<Session> | undefined;
let providers: Providers | undefined;
let memoryInterval: ReturnType<typeof setInterval> | undefined;

function ensureSession(): Promise<Session> {
  if (!providers) {
    throw new Error(
      "inner worker not initialised; outer must send `init` first",
    );
  }
  if (!sessionPromise) {
    post({ type: "phase", phase: "fetching-deps" });
    sessionPromise = (async () => {
      const s = await createSession({
        providers,
        hooks: {
          onTiming: (timing) => post({ type: "timing", timing }),
          onClasslibNames: (classNames) =>
            post({ type: "classlib-names", classNames }),
          onClasslibEntries: (entries) =>
            post({ type: "classlib-entries", entries }),
        },
      });
      s.onStdinRequested(() => post({ type: "stdin-requested" }));
      session = s;
      post({ type: "deps-ready" });
      return s;
    })();
    sessionPromise.catch(() => {
      sessionPromise = undefined;
      session = undefined;
    });
  }
  return sessionPromise;
}

function startMemorySampling(sess: Session): void {
  const memory = sess.getMemory();
  if (!memory) return;
  // JSPI yields on every host-promise await inside the guest
  // (Thread.sleep, blocking I/O, monitor contention), which lets this
  // setInterval fire even while `runtime.run()` is "in progress". For
  // CPU-bound inner loops with no awaits we won't sample between
  // yields - but those runs are usually short anyway.
  memoryInterval = setInterval(() => {
    post({ type: "memory", bytes: memory.buffer.byteLength });
  }, 100);
  // Post one sample immediately so the UI has a baseline before the
  // first interval tick fires.
  post({ type: "memory", bytes: memory.buffer.byteLength });
}

function stopMemorySampling(): void {
  if (memoryInterval) {
    clearInterval(memoryInterval);
    memoryInterval = undefined;
  }
}

// Compile-on-edit gen counter. If a newer compile request arrives
// while the current one is in flight (session.run or session.compile
// both hold the session mutex, so overlap is sequential but the next
// invocation may fire fresh teavm output based on stale source),
// we drop the stale result so markers only reflect the latest edit.
let compileGen = 0;

async function handleCompile(msg: {
  files: Record<string, string>;
  activeFile?: string;
}): Promise<void> {
  const sess = session ?? (await sessionPromise?.catch(() => undefined));
  if (!sess) return; // not initialised yet - next edit triggers another compile
  const gen = ++compileGen;
  const result = await sess.compile({
    files: msg.files,
    activeFile: msg.activeFile,
  });
  if (gen !== compileGen) return;
  if ("skipped" in result && result.skipped) return; // busy with a run
  // Always post diagnostics so Monaco markers clear when the error
  // set empties out. Empty array = clear.
  const diagnostics = "diagnostics" in result ? result.diagnostics : [];
  post({ type: "diagnostics", diagnostics });
}

async function handleRun(msg: {
  files: Record<string, string>;
  activeFile?: string;
}): Promise<void> {
  let sess: Session;
  try {
    sess = await ensureSession();
  } catch (err) {
    post({
      type: "error",
      stage: "fetch-deps",
      message: err instanceof Error ? err.message : String(err),
    });
    return;
  }

  startMemorySampling(sess);
  try {
    const hooks: PipelineHooks = {
      onPhase: (phase) => post({ type: "phase", phase }),
      onLog: (message) => post({ type: "log", message }),
      onTiming: (timing) => post({ type: "timing", timing }),
      onChannelEvent: (event) => post({ type: "channel-event", event }),
    };
    const result: PipelineResult = await sess.run(
      { files: msg.files, activeFile: msg.activeFile },
      hooks,
    );
    if (result.ok) {
      // Strip the `.class` suffix so the editor's symbol store sees
      // the same internal-name format as classlib entries.
      const classNames = result.classes.map((c) =>
        c.name.endsWith(".class") ? c.name.slice(0, -".class".length) : c.name,
      );
      post({ type: "compiled", classNames });
      post({ type: "done", ok: true, mainClass: result.mainClass });
      return;
    }
    if (result.stage === "compile" && result.diagnostics) {
      post({ type: "diagnostics", diagnostics: result.diagnostics });
    }
    post({
      type: "error",
      stage: result.stage,
      message: result.error,
      failure: result.stage === "run" ? result.failure : undefined,
    });
    // On wasm-trap the instance is poisoned - tell the outer to drop
    // us so the next run gets a fresh inner. The outer sees this via
    // the `failure.reason` on the forwarded error event.
  } catch (err) {
    post({
      type: "error",
      stage: "unknown",
      message: err instanceof Error ? err.message : String(err),
    });
  } finally {
    stopMemorySampling();
  }
}

ctx.addEventListener("message", (event: MessageEvent<InnerIn>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === "init") {
    const teavmWasm = new Uint8Array(msg.teavmWasm);
    const teavmSdk = new Uint8Array(msg.teavmSdk);
    const modules = msg.ristrettoModules;
    const jdk = msg.jdk;
    const libraries = msg.libraries;
    providers = {
      teavmWasm: async () => teavmWasm,
      teavmSdk: async () => teavmSdk,
      // Names are unused inside the Session - the outer has already
      // called ristrettoCore for each and shipped us the Modules. We
      // surface the keys here just to satisfy the Providers contract.
      ristrettoCoreNames: Object.keys(modules),
      ristrettoCore: async (name) => {
        const mod = modules[name];
        if (!mod) throw new Error(`unknown ristretto core: ${name}`);
        return mod;
      },
      jdkPreopen: async () => jdk,
      libraryPreopens: async () => libraries,
    };
    // Pre-warm the session eagerly on init. Two reasons:
    // (1) classlib-names / classlib-entries fire during createSession
    //     - the editor needs them for autocomplete BEFORE the first
    //     Run, otherwise the user types `Str` and sees nothing.
    // (2) The first Run then only pays for compile + VM invocation,
    //     not the full cold instantiate.
    void ensureSession().catch(() => {
      // handleRun will retry + surface the real error; swallow here
      // so an unhandled-rejection warning doesn't fire in the worker.
    });
    return;
  }

  if (msg.type === "run") {
    void handleRun(msg);
    return;
  }

  if (msg.type === "compile") {
    void handleCompile(msg);
    return;
  }

  if (msg.type === "stdin") {
    // Push bytes into the active session's stdin queue. A no-op if
    // the session hasn't been created yet (user can't type before a
    // run starts anyway).
    session?.pushStdin(msg.bytes);
    return;
  }

  if (msg.type === "stdin-close") {
    session?.closeStdin();
    return;
  }
});

// Signal readiness to the outer. Sent before any `init` is received so
// the outer knows the worker's message handler is attached. The outer
// gates on this before posting `init`.
void Promise.resolve().then(() => {
  ctx.postMessage({ type: "__inner_ready__" });
});
