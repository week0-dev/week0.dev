// Spawn a CodeSim outer worker. Vite resolves the URL to a separate
// worker chunk — the WPILib bundle is only fetched when a CodeSim route
// actually mounts. Pair with `CodeRunnerProvider.createWorker`.
export function createCodeSimWorker(): Worker {
  return new Worker(new URL("./code-sim.worker.ts", import.meta.url), {
    type: "module",
  });
}
