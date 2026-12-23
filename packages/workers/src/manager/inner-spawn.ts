/// <reference lib="webworker" />
// Spawn factory for the code inner worker. Called by the manager
// whenever it needs a fresh inner (first task, after wasm-trap, after
// explicit reset). Vite handles the `new URL(...)` inside `new Worker`
// as a worker chunk; this works from inside a workspace package the
// same way it works from `web/` (confirmed in plan survey).

export function spawnCodeInner(): Worker {
  return new Worker(new URL("../inners/code/code.worker.ts", import.meta.url), {
    type: "module",
  });
}
