// Verifies the Session API's core promise: expensive init work
// (createSession) happens once; subsequent session.run() calls skip
// the jdk-fetch / teavm-instantiate / ristretto-instantiate phases
// entirely, and the second+ run executes meaningfully faster than the
// first because ristretto's bootstrap-class init is amortised.

import { afterAll, beforeAll, describe, it, expect } from "vitest";

import {
  createSession,
  type Providers,
  type Session,
  type Timing,
  type TimingPhase,
} from "@week0/execution";
import { createNodeProviders } from "../fixtures/providers";

const TEST_TIMEOUT_MS = 120_000;

const HELLO = `class Main {
  public static void main(String[] args) {
    System.out.println("Hello, robot!");
  }
}
`;

let providers: Providers;
let session: Session | undefined;

beforeAll(async () => {
  providers = createNodeProviders();
  await Promise.all([
    providers.teavmWasm(),
    providers.teavmSdk(),
    providers.jdkPreopen(),
  ]);
}, TEST_TIMEOUT_MS);

afterAll(() => {
  session?.dispose();
});

const INIT_ONLY_PHASES: TimingPhase[] = [
  "jdk-fetch",
  "teavm-wasm-load",
  "teavm-sdk-load",
  "teavm-instantiate",
  "ristretto-cores-fetch",
  "ristretto-instantiate",
];

describe("createSession reuse", () => {
  it(
    "pays init cost once; subsequent runs skip init phases + run faster",
    async () => {
      const initTimings: Timing[] = [];
      session = await createSession({
        providers,
        hooks: { onTiming: (t) => initTimings.push(t) },
      });

      const initPhases = new Set(initTimings.map((t) => t.phase));
      for (const phase of INIT_ONLY_PHASES) {
        expect(initPhases.has(phase), `init should emit "${phase}"`).toBe(true);
      }

      const runs: Timing[][] = [];
      for (let i = 0; i < 4; i++) {
        const timings: Timing[] = [];
        const result = await session.run(
          { files: { "Main.java": HELLO }, activeFile: "Main.java" },
          { onTiming: (t) => timings.push(t) },
        );
        if (!result.ok) {
          throw new Error(
            `run ${i} failed: stage=${result.stage} error=${result.error}`,
          );
        }
        expect(result.stdout).toContain("Hello, robot!");
        runs.push(timings);
      }

      // No session.run should re-emit any init-phase timing — those
      // are only fired by createSession.
      for (let i = 0; i < runs.length; i++) {
        const runPhases = new Set(runs[i].map((t) => t.phase));
        for (const phase of INIT_ONLY_PHASES) {
          expect(
            runPhases.has(phase),
            `run ${i} must not re-emit "${phase}"`,
          ).toBe(false);
        }
      }

      // Cost signal: each run should emit teavm-compile + vm-run + total.
      for (let i = 0; i < runs.length; i++) {
        const runPhases = new Set(runs[i].map((t) => t.phase));
        for (const phase of ["teavm-compile", "vm-run", "total"] as const) {
          expect(runPhases.has(phase), `run ${i} must emit "${phase}"`).toBe(
            true,
          );
        }
      }

      // Warm wins: the first run's vm-run pays bootstrap-class
      // <clinit> that subsequent runs amortise. We require the
      // warm-average to be at least ~20% below the first run's cost
      // so a regression that disables the cache would trip this
      // without being too flaky.
      const vmRun = runs.map((ts) => ts.find((t) => t.phase === "vm-run")!.ms);
      const warmAvg = (vmRun[1] + vmRun[2] + vmRun[3]) / 3;
      expect(
        warmAvg,
        `warm avg ${warmAvg.toFixed(1)}ms should be < 80% of cold ${vmRun[0].toFixed(1)}ms`,
      ).toBeLessThan(vmRun[0] * 0.8);
    },
    TEST_TIMEOUT_MS,
  );
});
