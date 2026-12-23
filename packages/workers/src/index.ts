// Main-thread surface for @week0/workers.
//
// What's exported from here is what a UI module (e.g. the editor store)
// imports: the WorkerClient class, channel definitions for each inner
// worker, and the thin `spawnManager` helper that boots the manager
// worker. The protocol primitives themselves live at
// `@week0/workers/protocol`; the manager worker entry sits at
// `@week0/workers/manager` and is instantiated via
// `new Worker(new URL(...))`, not imported as a module.

export { createCodeClient, spawnManager, WorkerClient } from "./client";
export {
  CODE_CHANNEL,
  type CodeEvent,
  type CodeRequest,
  type ErrorStage,
} from "./inners/code/protocol";
