// `code` channel: the Java compile/run worker's Request/Event protocol.
// Payload shapes mirror the old `ExecutionRequest` / `ExecutionEvent`
// unions in `@week0/execution/src/core/types.ts`, re-packaged into the
// Request<T, P> / Event<T, P> primitive so a correlation id lives on
// every request and reply events can be matched back to their caller.
//
// Division between request/response and streaming events:
//
//   Correlated replies (caller awaits via `.request(type, payload, expect)`):
//     run       → done | error
//     prefetch  → deps-ready | error
//     compile   → compiled | error    (streams diagnostics first)
//     stop      → stopped
//
//   Streams (caller subscribes via `.on(type, handler)`):
//     phase, deps-progress, log, diagnostics, timing, memory,
//     stdin-requested, classlib-names, classlib-entries, channel-event
//
//   Fire-and-forget (no reply event):
//     reset, stdin, stdin-close

import type {
  ChannelEvent,
  ClasslibEntryMetadata,
  Diagnostic,
  PipelinePhase,
  RunFailureDetails,
  SourceMap,
  Timing,
} from "@week0/execution";
import { defineChannel, type Event, type Request } from "../../protocol";

export type ErrorStage =
  "fetch-deps" | "compile" | "run" | "pick-main" | "unknown";

export type CodeRequest =
  | Request<"run", { files: SourceMap; activeFile?: string }>
  | Request<"prefetch", undefined>
  | Request<"compile", { files: SourceMap; activeFile?: string }>
  | Request<"stop", undefined>
  /** Discard byte caches + compiled Modules. Next run is fully cold. */
  | Request<"reset", undefined>
  | Request<"stdin", { bytes: Uint8Array }>
  | Request<"stdin-close", undefined>;

export type CodeEvent =
  // --- streams ---
  | Event<"phase", { phase: PipelinePhase }>
  | Event<"deps-progress", { received: number; total: number | null }>
  | Event<"log", { message: string }>
  | Event<"diagnostics", { diagnostics: Diagnostic[] }>
  | Event<"timing", { timing: Timing }>
  | Event<"memory", { bytes: number }>
  | Event<"stdin-requested", undefined>
  | Event<"classlib-names", { classNames: readonly string[] }>
  | Event<"classlib-entries", { entries: readonly ClasslibEntryMetadata[] }>
  | Event<"channel-event", { event: ChannelEvent }>
  // --- correlated replies ---
  | Event<"deps-ready", undefined>
  | Event<"compiled", { classNames: readonly string[] }>
  | Event<"stopped", undefined>
  | Event<"done", { mainClass?: string }>
  | Event<
      "error",
      { stage: ErrorStage; message: string; failure?: RunFailureDetails }
    >;

export const CODE_CHANNEL = defineChannel<CodeRequest, CodeEvent>("code");
