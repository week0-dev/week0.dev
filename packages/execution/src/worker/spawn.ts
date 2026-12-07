// Helper for outer workers to spawn the inner. Lives in the execution
// package so the `new URL("./inner.ts", import.meta.url)` call
// resolves against this file's location — Vite then bundles the inner
// as a separate worker chunk per consuming app, each with its own
// transformed module graph (but identical source).

export function createInnerWorker(): Worker {
  return new Worker(new URL("./inner.ts", import.meta.url), {
    type: "module",
  });
}
