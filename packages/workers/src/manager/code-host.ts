/// <reference lib="webworker" />
// Code-channel host inside the manager worker. Owns:
//   - the Providers (built lazily on first task)
//   - the cached init data (teavm bytes, ristretto Modules, JDK
//     preopen, library preopens) - survives inner-worker termination
//     so a wasm-trap doesn't re-fetch
//   - the inner worker handle + its lifecycle
//   - the correlation id of the active `run` / `prefetch` so terminal
//     events (`done`, `deps-ready`, `error`, `stopped`) can be
//     correlated back to the awaiting main-thread promise
//
// The host isolates channel-specific state from the generic manager
// envelope router. Adding a second channel (classfile parser, CRDT)
// means a sibling host, not a rewrite.

import type { FsNode, Preopen, Providers } from "@week0/execution";
import type { CodeEvent, CodeRequest } from "../inners/code/protocol";
import { createWorkerProviders } from "../inners/code/providers";
import { spawnCodeInner } from "./inner-spawn";
import type { InnerIn, InnerOut } from "../inners/code/inner-protocol";

type InitData = {
  teavmWasm: ArrayBuffer;
  teavmSdk: ArrayBuffer;
  teavmGlueUrl: string;
  ristrettoGlueUrl: string;
  ristrettoModules: Record<string, WebAssembly.Module>;
  jdk: { mountPath: string; classpath: string[]; tree: FsNode };
  libraries: readonly Preopen[];
};

export type CodeHostCtx = {
  /** Emit a CodeEvent back to the main thread. The caller wraps in
   *  an Envelope with the correct channel tag. */
  emit(evt: CodeEvent): void;
};

export function createCodeHost(ctx: CodeHostCtx) {
  let providers: Providers | undefined;
  let initDataPromise: Promise<InitData> | undefined;
  let inner: Worker | undefined;
  let innerReady: Promise<Worker> | undefined;

  // Correlation id of the active run (if any). Set on `run`, cleared
  // when the inner emits `done` or `error`. On `stop` we fail this
  // id so the awaiting promise settles with an error.
  let runRequestId: string | undefined;
  // Same for the active prefetch - cleared on `deps-ready` or error.
  let prefetchRequestId: string | undefined;

  const ensureProviders = (): Providers => {
    if (!providers) {
      providers = createWorkerProviders({
        onDepsProgress: (received, total) =>
          ctx.emit({ type: "deps-progress", payload: { received, total } }),
      });
    }
    return providers;
  };

  const materialiseInitData = (): Promise<InitData> => {
    if (!initDataPromise) {
      initDataPromise = (async () => {
        const p = ensureProviders();
        const [
          teavmBytes,
          teavmSdkBytes,
          teavmGlueUrl,
          ristrettoGlueUrl,
          jdk,
          libraries,
        ] = await Promise.all([
          p.teavmWasm(),
          p.teavmSdk(),
          p.teavmGlueUrl(),
          p.ristrettoGlueUrl(),
          p.jdkPreopen(),
          p.libraryPreopens ? p.libraryPreopens() : Promise.resolve([]),
        ]);
        // Pre-compile every ristretto core Module jco emits. Adding
        // another core on a dep bump is a no-op change here.
        const ristrettoModules: Record<string, WebAssembly.Module> = {};
        await Promise.all(
          p.ristrettoCoreNames.map(async (name) => {
            ristrettoModules[name] = await p.ristrettoCore(name);
          }),
        );
        const toBuffer = (v: Uint8Array | ArrayBuffer): ArrayBuffer => {
          if (v instanceof Uint8Array) {
            // Copy into a fresh ArrayBuffer so the view's storage is
            // detached from the caller's (which may be a SharedArrayBuffer-
            // backed view that's not structured-cloneable via postMessage).
            const out = new ArrayBuffer(v.byteLength);
            new Uint8Array(out).set(v);
            return out;
          }
          return v;
        };
        return {
          teavmWasm: toBuffer(teavmBytes),
          teavmSdk: toBuffer(teavmSdkBytes),
          teavmGlueUrl,
          ristrettoGlueUrl,
          ristrettoModules,
          jdk,
          libraries,
        };
      })();
      initDataPromise.catch(() => {
        initDataPromise = undefined;
        providers = undefined;
      });
    }
    return initDataPromise;
  };

  const sendInner = (msg: InnerIn): void => {
    inner?.postMessage(msg);
  };

  const attachInnerRelay = (w: Worker): void => {
    w.addEventListener("message", (ev: MessageEvent<InnerOut>) => {
      const msg = ev.data;
      if (!msg) return;
      // "ready" is handled during spawn; "deps-ready" is correlated
      // with the oldest prefetch request. "event" is the general
      // forward lane.
      if (msg.kind === "ready") return;
      if (msg.kind === "deps-ready") {
        if (prefetchRequestId) {
          ctx.emit({
            correlationId: prefetchRequestId,
            type: "deps-ready",
            payload: undefined,
          });
          prefetchRequestId = undefined;
        }
        return;
      }
      const evt = msg.evt;
      if (evt.type === "done" || evt.type === "error") {
        runRequestId = undefined;
        // If the error is a wasm-trap, the inner is poisoned - drop it
        // so the next run spawns a fresh one. initData stays cached.
        if (
          evt.type === "error" &&
          evt.payload.failure?.reason === "wasm-trap"
        ) {
          inner?.terminate();
          inner = undefined;
          innerReady = undefined;
        }
      }
      ctx.emit(evt);
    });
    w.addEventListener("error", (ev: ErrorEvent) => {
      if (runRequestId) {
        ctx.emit({
          correlationId: runRequestId,
          type: "error",
          payload: {
            stage: "unknown",
            message: `inner worker crashed: ${ev.message}`,
          },
        });
        runRequestId = undefined;
      }
      inner?.terminate();
      inner = undefined;
      innerReady = undefined;
    });
  };

  const spawnInner = (initData: InitData): Promise<Worker> =>
    new Promise<Worker>((resolve, reject) => {
      const w = spawnCodeInner();
      const onReady = (ev: MessageEvent<InnerOut>) => {
        if (ev.data?.kind !== "ready") return;
        w.removeEventListener("message", onReady);
        w.removeEventListener("error", onError);
        w.postMessage({
          kind: "init",
          teavmWasm: initData.teavmWasm,
          teavmSdk: initData.teavmSdk,
          teavmGlueUrl: initData.teavmGlueUrl,
          ristrettoGlueUrl: initData.ristrettoGlueUrl,
          ristrettoModules: initData.ristrettoModules,
          jdk: initData.jdk,
          libraries: initData.libraries,
        } satisfies InnerIn);
        attachInnerRelay(w);
        resolve(w);
      };
      const onError = (ev: ErrorEvent) => {
        w.removeEventListener("message", onReady);
        w.removeEventListener("error", onError);
        reject(new Error(`inner worker init failed: ${ev.message}`));
      };
      w.addEventListener("message", onReady);
      w.addEventListener("error", onError);
    });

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

  const stopInner = (reason: "stopped" | "reset", replyTo?: string): void => {
    inner?.terminate();
    inner = undefined;
    innerReady = undefined;
    if (runRequestId) {
      // The awaiting `run` promise needs to settle. For stop we emit
      // a `stopped` reply with the run's correlation id; the client
      // sees that as a protocol-mismatch (expect was `done`) and
      // rejects - matching today's behaviour where stop aborts a run.
      if (reason === "stopped") {
        ctx.emit({
          correlationId: runRequestId,
          type: "stopped",
          payload: undefined,
        });
      } else {
        ctx.emit({
          correlationId: runRequestId,
          type: "error",
          payload: { stage: "unknown", message: "reset" },
        });
      }
      runRequestId = undefined;
    }
    if (prefetchRequestId) {
      ctx.emit({
        correlationId: prefetchRequestId,
        type: "error",
        payload: { stage: "fetch-deps", message: reason },
      });
      prefetchRequestId = undefined;
    }
    if (reason === "reset") {
      initDataPromise = undefined;
      providers = undefined;
    }
    // Reply to the stop/reset request itself.
    if (replyTo) {
      ctx.emit({
        correlationId: replyTo,
        type: "stopped",
        payload: undefined,
      });
    }
  };

  /** Dispatch a channel request. `id` is the request's correlation id
   *  so this host can echo it back on terminal events. */
  async function handleRequest(id: string, req: CodeRequest): Promise<void> {
    switch (req.type) {
      case "reset":
        stopInner("reset", id);
        return;

      case "stop":
        stopInner("stopped", id);
        return;

      case "prefetch": {
        prefetchRequestId = id;
        try {
          ctx.emit({ type: "phase", payload: { phase: "fetching-deps" } });
          await materialiseInitData();
          await ensureInner();
          // `deps-ready` arrives via the inner relay and gets the
          // correlation id attached there.
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          stopInner("reset"); // caches poisoned
          ctx.emit({
            correlationId: id,
            type: "error",
            payload: { stage: "fetch-deps", message },
          });
          prefetchRequestId = undefined;
        }
        return;
      }

      case "stdin":
        sendInner({ kind: "stdin", bytes: req.payload.bytes });
        return;

      case "stdin-close":
        sendInner({ kind: "stdin-close" });
        return;

      case "compile": {
        // Compile-on-edit is fire-and-forget; diagnostics stream.
        if (!inner) {
          try {
            await ensureInner();
          } catch {
            return;
          }
        }
        sendInner({
          kind: "compile",
          files: req.payload.files,
          activeFile: req.payload.activeFile,
        });
        return;
      }

      case "run": {
        try {
          await ensureInner();
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          stopInner("reset");
          ctx.emit({
            correlationId: id,
            type: "error",
            payload: { stage: "fetch-deps", message },
          });
          return;
        }
        runRequestId = id;
        sendInner({
          kind: "run",
          requestId: id,
          files: req.payload.files,
          activeFile: req.payload.activeFile,
        });
        return;
      }
    }
  }

  return { handleRequest };
}
