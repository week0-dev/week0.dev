// Spawn the manager worker. Returns a `Transport` wrapping the
// Worker; pass it into `new WorkerClient(transport, CHANNEL)` to get
// a typed client.
//
// Vite resolves `new URL(...)` inside `new Worker(...)` as a worker
// chunk; this form works identically from inside a workspace package.

import { portTransport, type Transport } from "../protocol";

export function spawnManager(): Transport {
  const worker = new Worker(
    new URL("../manager/manager.worker.ts", import.meta.url),
    { type: "module" },
  );
  return portTransport(worker, { terminateOnDispose: true });
}
