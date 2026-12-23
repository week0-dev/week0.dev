// Ergonomic factory: spawn the manager worker, wrap it in a Transport,
// return a typed WorkerClient bound to the `code` channel. Call sites
// (editor stores, playground routes) pass this directly as the
// `createClient` prop on CodeRunnerProvider.

import { WorkerClient } from "./worker-client";
import { spawnManager } from "./spawn-manager";
import {
  CODE_CHANNEL,
  type CodeEvent,
  type CodeRequest,
} from "../inners/code/protocol";

export function createCodeClient(): WorkerClient<CodeRequest, CodeEvent> {
  return new WorkerClient(spawnManager(), CODE_CHANNEL);
}
