/// <reference lib="webworker" />
// Thin wrapper around @week0/execution/worker. Vite's `?url`
// imports in `createBrowserProviders` need to be resolved against the
// web app's module graph, so the providers factory stays here; the
// actual worker protocol and Session lifecycle live in the execution
// package so they're testable in one place.
//
// This is the OUTER worker. The inner is spawned via `createInnerWorker`
// below — Vite bundles it as a separate worker chunk. The outer holds
// byte caches + compiled Modules; the inner holds the live ristretto
// instance that a `stop` can safely terminate without losing warm
// state.

import { startExecutionWorker } from "@week0/execution/worker";
import { createInnerWorker } from "@week0/execution/spawn-inner";
import { createBrowserProviders } from "~/lib/providers";

startExecutionWorker({
  makeProviders: (post) =>
    createBrowserProviders({
      onDepsProgress: (received, total) =>
        post({ type: "deps-progress", received, total }),
    }),
  createInnerWorker,
});

// Re-export the worker protocol under the old module paths so consumers
// (editor, UI) don't have to chase an import move.
export type {
  ExecutionEvent as RunEvent,
  ExecutionRequest as RunRequest,
} from "@week0/execution/worker";
export type { Diagnostic, Timing } from "@week0/execution";
