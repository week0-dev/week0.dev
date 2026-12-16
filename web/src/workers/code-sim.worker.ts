/// <reference lib="webworker" />
// CodeSim worker — same shape as `code-runner.worker.ts` but with
// WPILib on the compile + runtime classpath. Lives in its own file (not
// a flag on code-runner) so the plain-Java CodeRunner variant stays
// lean: it never pays the ~1.3 MB WPILib bundle fetch or the ~120 ms
// extra teavm-javac init time. Two variants, two workers, per the
// split called out in `docs/agent-output/wpilib-sim/00-overview.md`
// ("Two editor variants, deliberately.").
//
// Wire new routes that need WPILib through `createCodeSimWorker` in
// the sibling factory file; `CodeRunnerProvider.createWorker` is the
// per-route pivot.

import { startExecutionWorker } from "@week0/execution/worker";
import { createInnerWorker } from "@week0/execution/spawn-inner";
import { createWorkerProviders } from "~/workers/providers";

startExecutionWorker({
  makeProviders: (post) =>
    createWorkerProviders({
      onDepsProgress: (received, total) =>
        post({ type: "deps-progress", received, total }),
      libraries: ["wpilib"],
    }),
  createInnerWorker,
});

// Re-export the worker protocol under the old module paths so consumers
// (editor, UI) don't have to chase an import move. Matches
// code-runner.worker.ts exactly — same protocol, different provider mix.
export type {
  ExecutionEvent as RunEvent,
  ExecutionRequest as RunRequest,
} from "@week0/execution/worker";
export type { Diagnostic, Timing } from "@week0/execution";
