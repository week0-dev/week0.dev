// Browser-mode bench for compileAndRun. Runs under the same
// vitest.pipeline.config.ts as pipeline.test.ts (Playwright + Chromium),
// so Vite resolves preview2-shim's browser variant and the WASI shim's
// resolution behaves like the production worker.
//
// Not wired into `pnpm test` — invoke explicitly via `pnpm test:bench`.
// Prints a markdown timing table; also writes compact JSON to stdout
// for scraping. For sampling profiles, open the test URL in a real
// Firefox + DevTools → Performance (vitest browser runs are headful if
// you pass `--browser.headless=false`).

import { beforeAll, describe, it } from "vitest";
import { runBench, formatMarkdown, WORKLOADS } from "@week0/execution/bench";
import type { Providers } from "@week0/execution";
import { createNodeProviders } from "../fixtures/providers";

const TEST_TIMEOUT_MS = 600_000;

let makeProviders: () => Providers;

beforeAll(async () => {
  // Warm every byte source once at module scope; each cold Providers
  // closure below then reuses the warmed values — "cold" means "fresh
  // Providers object" not "fresh disk read".
  //
  // WPILib is on the classpath for every workload (controlled by
  // BENCH_WITH_WPILIB=0 to opt out). The point: measure teavm-compile
  // under realistic conditions where the compiler has to index the
  // WPILib jars at session init.
  const withWpilib =
    (globalThis as { BENCH_WITH_WPILIB?: string }).BENCH_WITH_WPILIB !== "0";
  const shared = createNodeProviders({ withWpilib });
  const [teavm, sdk, jdk, libraries] = await Promise.all([
    shared.teavmWasm(),
    shared.teavmSdk(),
    shared.jdkPreopen(),
    shared.libraryPreopens ? shared.libraryPreopens() : Promise.resolve([]),
  ]);
  console.log(
    `[bench] WPILib on classpath: ${withWpilib} (${libraries.length} library bundle(s))`,
  );
  makeProviders = () => ({
    teavmWasm: async () => teavm,
    teavmSdk: async () => sdk,
    ristrettoCoreNames: shared.ristrettoCoreNames,
    ristrettoCore: shared.ristrettoCore,
    jdkPreopen: async () => jdk,
    libraryPreopens: libraries.length > 0 ? async () => libraries : undefined,
  });
}, TEST_TIMEOUT_MS);

describe("pipeline bench", () => {
  it(
    "compiles + runs each workload and reports timings",
    async () => {
      const warmup = Number(
        (globalThis as { BENCH_WARMUP?: string }).BENCH_WARMUP ?? 1,
      );
      const iters = Number(
        (globalThis as { BENCH_ITERS?: string }).BENCH_ITERS ?? 3,
      );

      const result = await runBench({
        workloads: WORKLOADS,
        warmup,
        iters,
        makeProviders,
        onProgress: (m) => console.log(`[bench] ${m}`),
      });

      console.log("\n" + formatMarkdown(result));
      console.log("BENCH_JSON: " + JSON.stringify({ stats: result.stats }));

      const errors = result.runs.filter((r) => !r.ok);
      if (errors.length > 0) {
        throw new Error(
          `${errors.length} run(s) failed: ` +
            errors.map((e) => `${e.workload}/${e.mode}: ${e.error}`).join("; "),
        );
      }
    },
    TEST_TIMEOUT_MS,
  );
});
