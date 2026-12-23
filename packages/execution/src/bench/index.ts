// Portable bench harness: pure stats + markdown formatting + workload
// corpus. Requires a caller-supplied Providers factory so it runs in
// whatever environment can resolve preview2-shim's browser variant
// (vitest browser mode, Playwright, a page served by the dev server).
// See web/tests/pipeline-bench.test.ts for the canonical caller.

export { runBench, formatMarkdown } from "./harness";
export { WORKLOADS } from "./workloads";
