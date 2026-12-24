/// <reference lib="webworker" />
// Code channel inner worker. Takes an `init` payload from the manager,
// boots a @week0/execution Session, and handles `run` / `compile` /
// `stdin` tasks. Posts `InnerEvent`s back to the manager, which wraps
// them in Envelopes and relays to the main thread.
//
// This file is only ever instantiated by `manager/inner-spawn.ts`
// via `new Worker(new URL("./code.worker.ts", import.meta.url))`.

import {
  createSession,
  type PipelineHooks,
  type PipelineResult,
  type Providers,
  type Session,
} from "@week0/execution";
import type { CodeEvent } from "./protocol";
import type {
  InnerEvent,
  InnerIn,
  InnerInit,
  InnerTask,
} from "./inner-protocol";

const ctx = self as unknown as DedicatedWorkerGlobalScope;

function post(e: InnerEvent): void {
  ctx.postMessage(e);
}

function emit<T extends CodeEvent["type"]>(
  type: T,
  payload: Extract<CodeEvent, { type: T }>["payload"],
  correlationId?: string,
): void {
  post({
    kind: "event",
    evt: { correlationId, type, payload } as CodeEvent,
  });
}

let session: Session | undefined;
let sessionPromise: Promise<Session> | undefined;
let providers: Providers | undefined;
let memoryInterval: ReturnType<typeof setInterval> | undefined;

/** Pre-warm the session on init so classlib hooks fire before the
 *  first Run - the editor needs autocomplete up before the user
 *  types their first character. */
function ensureSession(): Promise<Session> {
  if (!providers) {
    throw new Error(
      "inner worker not initialised; manager must send `init` first",
    );
  }
  if (!sessionPromise) {
    emit("phase", { phase: "fetching-deps" });
    sessionPromise = (async () => {
      const s = await createSession({
        providers,
        hooks: {
          onTiming: (timing) => emit("timing", { timing }),
          onClasslibNames: (classNames) =>
            emit("classlib-names", { classNames }),
          onClasslibEntries: (entries) => emit("classlib-entries", { entries }),
        },
      });
      s.onStdinRequested(() => emit("stdin-requested", undefined));
      session = s;
      post({ kind: "deps-ready" });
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
  // JSPI yields on every host-promise await inside the guest, which
  // lets this setInterval fire during the "running" phase. CPU-bound
  // loops with no awaits won't be sampled between yields - those runs
  // tend to be short anyway.
  memoryInterval = setInterval(() => {
    emit("memory", { bytes: memory.buffer.byteLength });
  }, 100);
  emit("memory", { bytes: memory.buffer.byteLength });
}

function stopMemorySampling(): void {
  if (memoryInterval) {
    clearInterval(memoryInterval);
    memoryInterval = undefined;
  }
}

// Compile-on-edit gen counter. If a newer compile arrives while one
// is in flight we drop the stale result so markers only reflect the
// latest edit.
let compileGen = 0;

async function handleCompile(
  msg: Extract<InnerTask, { kind: "compile" }>,
): Promise<void> {
  const sess = session ?? (await sessionPromise?.catch(() => undefined));
  if (!sess) return; // not initialised yet - next edit triggers another compile
  const gen = ++compileGen;
  const result = await sess.compile({
    files: msg.files,
    activeFile: msg.activeFile,
  });
  if (gen !== compileGen) return;
  if ("skipped" in result && result.skipped) return; // busy with a run
  const diagnostics = "diagnostics" in result ? result.diagnostics : [];
  emit("diagnostics", { diagnostics });
}

async function handleRun(
  msg: Extract<InnerTask, { kind: "run" }>,
): Promise<void> {
  const { requestId } = msg;
  let sess: Session;
  try {
    sess = await ensureSession();
  } catch (err) {
    emit(
      "error",
      {
        stage: "fetch-deps",
        message: err instanceof Error ? err.message : String(err),
      },
      requestId,
    );
    return;
  }

  startMemorySampling(sess);
  try {
    const hooks: PipelineHooks = {
      onPhase: (phase) => emit("phase", { phase }),
      onLog: (message) => emit("log", { message }),
      onTiming: (timing) => emit("timing", { timing }),
      onChannelEvent: (event) => emit("channel-event", { event }),
    };
    const result: PipelineResult = await sess.run(
      { files: msg.files, activeFile: msg.activeFile },
      hooks,
    );
    if (result.ok) {
      const classNames = result.classes.map((c) =>
        c.name.endsWith(".class") ? c.name.slice(0, -".class".length) : c.name,
      );
      emit("compiled", { classNames });
      emit("done", { mainClass: result.mainClass }, requestId);
      return;
    }
    if (result.stage === "compile" && result.diagnostics) {
      emit("diagnostics", { diagnostics: result.diagnostics });
    }
    emit(
      "error",
      {
        stage: result.stage,
        message: result.error,
        failure: result.stage === "run" ? result.failure : undefined,
      },
      requestId,
    );
  } catch (err) {
    emit(
      "error",
      {
        stage: "unknown",
        message: err instanceof Error ? err.message : String(err),
      },
      requestId,
    );
  } finally {
    stopMemorySampling();
  }
}

function handleInit(msg: InnerInit): void {
  const teavmWasm = new Uint8Array(msg.teavmWasm);
  const teavmSdk = new Uint8Array(msg.teavmSdk);
  const modules = msg.ristrettoModules;
  const jdk = msg.jdk;
  const libraries = msg.libraries;
  providers = {
    teavmWasm: async () => teavmWasm,
    teavmSdk: async () => teavmSdk,
    teavmGlueUrl: async () => msg.teavmGlueUrl,
    ristrettoGlueUrl: async () => msg.ristrettoGlueUrl,
    // Names are unused inside Session - the manager has already
    // compiled the Modules and shipped them here. Surface the keys to
    // satisfy the Providers contract.
    ristrettoCoreNames: Object.keys(modules),
    ristrettoCore: async (name) => {
      const mod = modules[name];
      if (!mod) throw new Error(`unknown ristretto core: ${name}`);
      return mod;
    },
    jdkPreopen: async () => jdk,
    libraryPreopens: async () => libraries,
  };
  void ensureSession().catch(() => {
    // handleRun retries + surfaces the real error; swallow here to
    // avoid an unhandled-rejection warning in the worker.
  });
}

ctx.addEventListener("message", (event: MessageEvent<InnerIn>) => {
  const msg = event.data;
  if (!msg) return;

  switch (msg.kind) {
    case "init":
      handleInit(msg);
      return;
    case "run":
      void handleRun(msg);
      return;
    case "compile":
      void handleCompile(msg);
      return;
    case "stdin":
      session?.pushStdin(msg.bytes);
      return;
    case "stdin-close":
      session?.closeStdin();
      return;
  }
});

// Readiness ping. Manager gates on this before posting `init`.
void Promise.resolve().then(() => {
  post({ kind: "ready" });
});
