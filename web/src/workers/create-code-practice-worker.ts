// Spawn a CodePractice outer worker. Vite resolves the URL to a
// separate worker chunk — the practice-field bundle is only fetched
// when a Practice variant route actually mounts. Pair with
// `CodeRunnerProvider.createWorker`.
export function createCodePracticeWorker(): Worker {
  return new Worker(new URL("./code-practice.worker.ts", import.meta.url), {
    type: "module",
  });
}
