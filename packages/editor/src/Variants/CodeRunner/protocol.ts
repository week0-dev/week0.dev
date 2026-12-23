// Re-exports for the editor-level view of the code worker's protocol.
// The authoritative types live in @week0/workers (per-channel
// Request/Event) and @week0/execution (compute payloads: Diagnostic,
// Timing, PipelinePhase, RunFailureDetails). Everything consumed by
// editor stores + tests is re-exported from here so a future protocol
// move doesn't ripple to every consumer file.

import type { CodeEvent, CodeRequest, WorkerClient } from "@week0/workers";

export type {
  Diagnostic,
  Timing,
  TimingPhase,
  PipelinePhase,
  RunFailureDetails,
  RunFailureReason,
} from "@week0/execution";
export type { CodeEvent, CodeRequest } from "@week0/workers";

/** Typed worker client for the `code` channel. Produced by
 *  `createCodeClient()` from `@week0/workers`. */
export type CodeClient = WorkerClient<CodeRequest, CodeEvent>;
