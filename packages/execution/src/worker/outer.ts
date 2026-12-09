/// <reference lib="webworker" />
// Shared worker entry for the execution pipeline.
//
// Nested-worker architecture: this is the OUTER. It owns the byte
// caches (teavm bytes, compiled ristretto Modules, parsed JDK tree)
// and spawns an INNER worker (see ./inner.ts) that holds the
// live ristretto instance. Reasons:
//
// - Stop/cancel: `innerWorker.terminate()` kills a long-running Java
//   program instantly. Outer respawns inner, re-sends cached Modules,
//   and the next run is warm (no fetch, no `WebAssembly.compile`).
// - Memory sampling: inner polls `wasm.memory.buffer.byteLength` on a
//   JSPI yield interval and posts samples back; outer relays to main.
// - Fault isolation: a wasm trap poisons the inner but not the outer's
//   cache, so recovery is a reset-inner, not a reset-everything.

import type {
  ExecutionEvent,
  ExecutionRequest,
  FsNode,
  Preopen,
  Providers,
} from "../core/types";

export type { ExecutionEvent, ExecutionRequest } from "../core/types";

export type MakeProviders = (
  post: (event: ExecutionEvent) => void,
) => Providers;

export type StartOptions = {
  /**
   * Called lazily on first `run` or `prefetch`. Providers supply raw
   * byte sources; the outer worker fetches once, compiles ristretto
   * core Modules, and shares those with the inner worker.
   */
  makeProviders: MakeProviders;
  /**
   * Factory for the inner worker. Each outer caller (production
   * code-runner, dev profiler) needs its own `new Worker(new URL(...),
   * import.meta.url)` call so Vite bundles the inner correctly for
   * that app. The factory is called by the outer whenever it needs a
   * fresh inner (first run, after stop, after fatal error).
   */
  createInnerWorker: () => Worker;
};

type InitData = {
  teavmWasm: ArrayBuffer;
  teavmSdk: ArrayBuffer;
  ristrettoModules: Record<string, WebAssembly.Module>;
  jdk: { mountPath: string; classpath: string[]; tree: FsNode };
  libraries: readonly Preopen[];
};

type InnerReadyPing = { type: "__inner_ready__" };
type InnerFromInner = ExecutionEvent | InnerReadyPing;

export function startExecutionWorker(options: StartOptions): void {
  const ctx = self as unknown as DedicatedWorkerGlobalScope;
  const post = (event: ExecutionEvent) => ctx.postMessage(event);

  let providers: Providers | undefined;
  let initDataPromise: Promise<InitData> | undefined;
  let inner: Worker | undefined;
  let innerReady: Promise<Worker> | undefined;
  let runInFlight = false;

  const ensureProviders = (): Providers => {
    if (!providers) providers = options.makeProviders(post);
    return providers;
  };

  const materialiseInitData = (): Promise<InitData> => {
    if (!initDataPromise) {
      initDataPromise = (async () => {
        const p = ensureProviders();
        const [teavmBytes, teavmSdkBytes, jdk, libraries] = await Promise.all([
          p.teavmWasm(),
          p.teavmSdk(),
          p.jdkPreopen(),
          p.libraryPreopens ? p.libraryPreopens() : Promise.resolve([]),
        ]);
        // Pre-compile every ristretto core Module jco emits for this
        // runtime build. The exhaustive name list is read from the
        // runtime package's generated manifest and surfaced through
        // the Providers contract, so adding a 4th core on a dep bump
        // is a no-op change here.
        const ristrettoModules: Record<string, WebAssembly.Module> = {};
        await Promise.all(
          p.ristrettoCoreNames.map(async (name) => {
            ristrettoModules[name] = await p.ristrettoCore(name);
          }),
        );
        const toBuffer = (v: Uint8Array | ArrayBuffer): ArrayBuffer => {
          if (v instanceof Uint8Array) {
            // Copy into a fresh ArrayBuffer so the view's underlying
            // storage is detached from the caller's (which may be a
            // SharedArrayBuffer-backed view that's not structured-
            // cloneable via postMessage).
            const out = new ArrayBuffer(v.byteLength);
            new Uint8Array(out).set(v);
            return out;
          }
          return v;
        };
        return {
          teavmWasm: toBuffer(teavmBytes),
          teavmSdk: toBuffer(teavmSdkBytes),
          ristrettoModules,
          jdk,
          libraries,
        };
      })();
      initDataPromise.catch(() => {
        // Fetch or compile failed — drop so a retry can rebuild.
        initDataPromise = undefined;
        providers = undefined;
      });
    }
    return initDataPromise;
  };

  const spawnInner = (initData: InitData): Promise<Worker> => {
    const w = options.createInnerWorker();
    // Wait for the inner's ready ping, then send init.
    const ready = new Promise<Worker>((resolve, reject) => {
      const onMessage = (ev: MessageEvent<InnerFromInner>) => {
        if (ev.data && (ev.data as InnerReadyPing).type === "__inner_ready__") {
          w.removeEventListener("message", onMessage);
          w.removeEventListener("error", onError);
          w.postMessage({
            type: "init",
            teavmWasm: initData.teavmWasm,
            teavmSdk: initData.teavmSdk,
            ristrettoModules: initData.ristrettoModules,
            jdk: initData.jdk,
            libraries: initData.libraries,
          });
          resolve(w);
        }
      };
      const onError = (ev: ErrorEvent) => {
        w.removeEventListener("message", onMessage);
        w.removeEventListener("error", onError);
        reject(new Error(`inner worker init failed: ${ev.message}`));
      };
      w.addEventListener("message", onMessage);
      w.addEventListener("error", onError);
    });
    // Install the long-lived message relay (installed AFTER the ready
    // ping handler above resolves — ensures we don't double-handle the
    // init ping as a run event).
    ready.then(() => {
      w.addEventListener("message", (ev: MessageEvent<InnerFromInner>) => {
        const msg = ev.data;
        if (!msg) return;
        if ((msg as InnerReadyPing).type === "__inner_ready__") return;
        const event = msg as ExecutionEvent;
        if (event.type === "done" || event.type === "error") {
          runInFlight = false;
        }
        if (event.type === "error" && event.failure?.reason === "wasm-trap") {
          // The inner is poisoned. Terminate + forget so the next
          // run gets a fresh inner. initData is still cached.
          inner?.terminate();
          inner = undefined;
          innerReady = undefined;
        }
        post(event);
      });
      w.addEventListener("error", (ev: ErrorEvent) => {
        if (runInFlight) {
          post({
            type: "error",
            stage: "unknown",
            message: `inner worker crashed: ${ev.message}`,
          });
          runInFlight = false;
        }
        inner?.terminate();
        inner = undefined;
        innerReady = undefined;
      });
    });
    return ready;
  };

  const ensureInner = async (): Promise<Worker> => {
    if (inner && innerReady) return innerReady;
    if (!innerReady) {
      innerReady = (async () => {
        const initData = await materialiseInitData();
        const w = await spawnInner(initData);
        inner = w;
        return w;
      })();
      innerReady.catch(() => {
        innerReady = undefined;
        inner = undefined;
      });
    }
    return innerReady;
  };

  const stopInner = (reason: "stopped" | "reset"): void => {
    inner?.terminate();
    inner = undefined;
    innerReady = undefined;
    if (runInFlight) {
      if (reason === "stopped") {
        post({ type: "stopped" });
      }
      runInFlight = false;
    }
    if (reason === "reset") {
      initDataPromise = undefined;
      providers = undefined;
    }
  };

  ctx.addEventListener(
    "message",
    async (event: MessageEvent<ExecutionRequest>) => {
      const req = event.data;
      if (!req) return;

      if (req.type === "reset") {
        stopInner("reset");
        return;
      }

      if (req.type === "stop") {
        stopInner("stopped");
        return;
      }

      if (req.type === "prefetch") {
        try {
          post({ type: "phase", phase: "fetching-deps" });
          await materialiseInitData();
          await ensureInner();
          post({ type: "deps-ready" });
        } catch (err) {
          stopInner("reset");
          post({
            type: "error",
            stage: "fetch-deps",
            message: err instanceof Error ? err.message : String(err),
          });
        }
        return;
      }

      if (req.type === "stdin" || req.type === "stdin-close") {
        // Forward straight through to the inner. Harmless if no run
        // is in flight — the inner's session will drop it.
        inner?.postMessage(req);
        return;
      }

      if (req.type === "compile") {
        // Compile-on-edit: fire-and-forget to the inner. If the inner
        // isn't up yet, drop — the editor will debounce another
        // compile on the next keystroke anyway.
        if (!inner) {
          try {
            await ensureInner();
          } catch {
            return;
          }
        }
        inner?.postMessage({
          type: "compile",
          files: req.files,
          activeFile: req.activeFile,
        });
        return;
      }

      if (req.type !== "run") return;

      let w: Worker;
      try {
        w = await ensureInner();
      } catch (err) {
        stopInner("reset");
        post({
          type: "error",
          stage: "fetch-deps",
          message: err instanceof Error ? err.message : String(err),
        });
        return;
      }

      runInFlight = true;
      w.postMessage({
        type: "run",
        files: req.files,
        activeFile: req.activeFile,
      });
    },
  );
}
