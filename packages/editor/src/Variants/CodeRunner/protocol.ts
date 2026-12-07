// Re-export from @week0/execution. The protocol lives in the
// execution package so the production worker, the dev profiler worker,
// and any future test harness all speak the same message shapes.

export type {
  Diagnostic,
  Timing,
  TimingPhase,
  PipelinePhase,
  RunFailureDetails,
  RunFailureReason,
  ExecutionEvent as RunEvent,
  ExecutionRequest as RunRequest,
} from "@week0/execution";
