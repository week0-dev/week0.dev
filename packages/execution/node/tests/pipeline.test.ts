// End-to-end integration test for the TeaVM → JDK → ristretto pipeline,
// running outside the browser. The pipeline no longer depends on any
// module-level preview2-shim state, so Node + vitest hits the same code
// path as the browser worker without alias tricks.
//
// First run downloads the real JDK tarball (~140MB) into
// web/.cache/bundles/. Keep the warm cache around between runs; cold
// setup takes ~15–30s depending on network, warm runs are a few seconds
// per test.

import { describe, it, expect, beforeAll } from "vitest";

import { compileAndRun, type Providers } from "@week0/execution";
import { createNodeProviders } from "../fixtures/providers";

const TEST_TIMEOUT_MS = 120_000;

let providers: Providers;

beforeAll(async () => {
  providers = createNodeProviders();
  // Warm every byte source up front so the first test doesn't eat the
  // tar parse alone. The provider memoises each result internally.
  await Promise.all([
    providers.teavmWasm(),
    providers.teavmSdk(),
    providers.jdkPreopen(),
  ]);
}, TEST_TIMEOUT_MS);

describe("playground pipeline", () => {
  it(
    "compiles and runs a hello-world program",
    async () => {
      const result = await compileAndRun(
        {
          files: {
            "Main.java": `class Main {
  public static void main(String[] args) {
    System.out.println("Hello, robot!");
  }
}
`,
          },
        },
        providers,
      );
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      expect(result.stdout).toContain("Hello, robot!");
      expect(result.mainClass).toBe("Main");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "surfaces compile diagnostics for broken source",
    async () => {
      const result = await compileAndRun(
        {
          files: {
            "Main.java": `class Main {
  public static void main(String[] args) {
    System.out.println("missing semicolon")
  }
}
`,
          },
        },
        providers,
      );
      expect(result.ok).toBe(false);
      if (!result.ok && result.stage === "compile") {
        expect(result.diagnostics?.some((d) => d.severity === "error")).toBe(
          true,
        );
      } else {
        throw new Error(
          `expected compile failure, got ${result.ok ? "ok" : result.stage}`,
        );
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "picks the active file's class as main when multiple exist",
    async () => {
      const result = await compileAndRun(
        {
          files: {
            "Helper.java": `class Helper {
  public static void main(String[] args) {
    System.out.println("from helper");
  }
}
`,
            "Main.java": `class Main {
  public static void main(String[] args) {
    System.out.println("from main");
  }
}
`,
          },
          activeFile: "Main.java",
        },
        providers,
      );
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      expect(result.mainClass).toBe("Main");
      expect(result.stdout).toContain("from main");
      expect(result.stdout).not.toContain("from helper");
    },
    TEST_TIMEOUT_MS,
  );
});
