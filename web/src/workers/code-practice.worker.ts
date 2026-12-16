/// <reference lib="webworker" />
// CodePractice worker — same shape as `code-runner.worker.ts` but with
// the first-party `practice-field` bundle on the compile + runtime
// classpath. Lives in its own file (not a flag on code-runner) so plain
// CodeRunner lessons stay lean: they don't pay the practice-field fetch
// cost or carry its Java surface on autocomplete.
//
// The `native` methods on `dev.week0.practice.Robot` resolve through
// `ConfigurationBuilder::intrinsic` registrations in the runtime wasm;
// see `crates/runtime/src/component/intrinsics/practice_field.rs`. The
// bundle only ships the classfiles so compile + classload succeed.
//
// Wire new practice routes through `createCodePracticeWorker` in the
// sibling factory file; the lesson route pivots on `variant === "practice"`.

import { startExecutionWorker } from "@week0/execution/worker";
import { createInnerWorker } from "@week0/execution/spawn-inner";
import { createWorkerProviders } from "~/workers/providers";

startExecutionWorker({
  makeProviders: (post) =>
    createWorkerProviders({
      onDepsProgress: (received, total) =>
        post({ type: "deps-progress", received, total }),
      libraries: ["practice-field"],
    }),
  createInnerWorker,
});

// Mirror the protocol re-exports from code-runner.worker.ts /
// code-sim.worker.ts so consumers can swap factories without chasing
// type imports.
export type {
  ExecutionEvent as RunEvent,
  ExecutionRequest as RunRequest,
} from "@week0/execution/worker";
export type { Diagnostic, Timing } from "@week0/execution";
