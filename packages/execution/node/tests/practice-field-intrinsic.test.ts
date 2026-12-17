// End-to-end regression for the `dev.week0.practice.Robot.probe()I`
// intrinsic. Proves that `ConfigurationBuilder::intrinsic(...)` - the
// hook we added to our ristretto fork - reaches dispatch correctly:
//
//   Java calls `Robot.probe()`  (declared `static native int probe()`)
//   → ristretto resolves the signature "dev/week0/practice/Robot.probe()I"
//     through `MethodRegistry::method` → misses the compile-time static
//     registry → falls through to the downstream `extras` map → dispatches
//     our Rust fn `probe()` in `crates/runtime/src/component/intrinsics/
//     practice_field.rs` → returns Value::Int(42)
//   → Main prints "probe = 42"
//
// If the dispatch wiring regresses, Robot.probe() surfaces as
// UnsatisfiedLinkError or similar and the stdout assertion fails.

import { describe, it, expect, beforeAll } from "vitest";

import { compileAndRun, type Providers } from "@week0/execution";
import { createNodeProviders } from "../fixtures/providers";

const TEST_TIMEOUT_MS = 180_000;

let providers: Providers;

beforeAll(async () => {
  providers = createNodeProviders({ withPracticeField: true });
  await Promise.all([
    providers.teavmWasm(),
    providers.teavmSdk(),
    providers.jdkPreopen(),
    providers.libraryPreopens!(),
  ]);
}, TEST_TIMEOUT_MS);

const MAIN_SRC = `import dev.week0.practice.Robot;

class Main {
    public static void main(String[] args) {
        int value = Robot.probe();
        System.out.println("probe = " + value);
    }
}
`;

describe("practice-field intrinsic", () => {
  it(
    "Robot.probe() dispatches to the Rust intrinsic and returns 42",
    async () => {
      // Robot.java is NOT passed as source - it comes from the
      // practice-field bundle on the classpath, exactly as it will in
      // the browser PracticeVariant via createCodePracticeWorker.
      const result = await compileAndRun(
        {
          files: { "Main.java": MAIN_SRC },
          activeFile: "Main.java",
        },
        providers,
      );
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      expect(result.stdout).toContain("probe = 42");
    },
    TEST_TIMEOUT_MS,
  );
});
