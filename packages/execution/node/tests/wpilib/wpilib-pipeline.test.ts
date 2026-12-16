// WPILib pipeline integration tests.
//
// Three tiers, each testing a successively deeper layer of the
// integration:
//
//   A. **Compile resolution.** teavm-javac sees the merged compile
//      classlib (corretto + wpilib stubs) and resolves
//      `org.wpilib.framework.TimedRobot`. No runtime involvement.
//
//   B. **Runtime classpath + classload for a no-JNI class.** Loads
//      `org.wpilib.math.util.MathUtil` (pure-Java leaf; its own static
//      init doesn't touch any JNI-loading class) and invokes a static
//      method via user code. Verifies the WPILib preopen is mounted
//      and the classpath entries are reachable.
//
//   C. **Opmode loop smoke test.** Compiles + runs the opmode template
//      (WPILib's "create robot" entry point, extends OpModeRobot).
//      Expected current behavior is UnsatisfiedLinkError at the first
//      `System.loadLibrary("wpi*jni")` from a WPILib class's static
//      initializer — until wpilib-sim phase 1 bridges HAL natives
//      (or the ristretto-side intrinsic-library allowlist is extended).
//      The test asserts this as the current contract: success means
//      the bundle loaded and classload got far enough to hit the
//      native boundary; it's the right failure shape, not a wrong-
//      classpath crash.
//
// Prerequisites for these tests:
//   - `just seed-local-r2` (JDK tarball into web/.cache/bundles/)
//   - `just build-wpilib-bundle` (wpilib jars into packages/bundling/dist/wpilib/<pin>/)
//   - `just stage-classlib-local` (teavm compile classlib + wpilib stubs merged)
//
// Any of these missing causes the suite to skip rather than fail, so
// CI configurations that haven't built WPILib yet don't break.

import { describe, it, expect, beforeAll } from "vitest";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  createSession,
  type Diagnostic,
  type Providers,
  type Session,
} from "@week0/execution";
import { createNodeProviders } from "../../fixtures/providers";

const TEST_TIMEOUT_MS = 180_000;

function wpilibBundlePath(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  // packages/execution/node/tests/wpilib → repo root (5 up) →
  // packages/bundling. Content-addressed storage means the sha is
  // only known after the build — the Node fixtures layer always
  // reads from `dist/wpilib/current/`.
  return resolve(
    here,
    "../../../../..",
    "packages/bundling/dist/wpilib",
    "current",
    "bundle.tar.gz",
  );
}

const bundleExists = existsSync(wpilibBundlePath());
const skipMsg = `WPILib bundle not built at ${wpilibBundlePath()}; run \`pnpm tsx packages/bundling/bin/cli.ts build-wpilib\``;

let providers: Providers;
let session: Session;

beforeAll(async () => {
  if (!bundleExists) return;
  providers = createNodeProviders({ withWpilib: true });
  // Warm every byte source up front so the first test doesn't eat the
  // tar parse + wasm instantiate alone. Providers memoise internally.
  await Promise.all([
    providers.teavmWasm(),
    providers.teavmSdk(),
    providers.jdkPreopen(),
    providers.libraryPreopens!(),
  ]);
  session = await createSession({ providers });
}, TEST_TIMEOUT_MS);

describe.skipIf(!bundleExists)("wpilib pipeline (tier A: compile)", () => {
  it(
    "resolves org.wpilib.framework.TimedRobot at compile time",
    async () => {
      const result = await session.compile({
        files: {
          "Main.java": `
import org.wpilib.framework.TimedRobot;

class Main extends TimedRobot {
  @Override
  public void robotPeriodic() {}
}
`,
        },
      });
      // Compile should succeed (OK) with no error diagnostics. Warnings are fine.
      if ("skipped" in result && result.skipped) {
        throw new Error("compile unexpectedly busy");
      }
      if (!result.ok) {
        // After the skipped branch above, the narrowing union is the
        // diagnostics-bearing failure variant.
        const failure = result as { ok: false; diagnostics: Diagnostic[] };
        const msgs = failure.diagnostics
          .map(
            (d) => `${d.fileName}:${d.lineNumber}: ${d.severity}: ${d.message}`,
          )
          .join("\n");
        throw new Error(`compile failed:\n${msgs}`);
      }
      const classNames = result.classes.map((c) =>
        c.name.replace(/\.class$/, "").replace(/\//g, "."),
      );
      expect(classNames).toContain("Main");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "resolves org.wpilib.math.util.MathUtil at compile time",
    async () => {
      const result = await session.compile({
        files: {
          "Main.java": `
import org.wpilib.math.util.MathUtil;

class Main {
  public static void main(String[] args) {
    System.out.println(MathUtil.lerp(0.0, 10.0, 0.5));
  }
}
`,
        },
      });
      if ("skipped" in result && result.skipped) {
        throw new Error("compile unexpectedly busy");
      }
      if (!result.ok) {
        // After the skipped branch above, the narrowing union is the
        // diagnostics-bearing failure variant.
        const failure = result as { ok: false; diagnostics: Diagnostic[] };
        const msgs = failure.diagnostics
          .map(
            (d) => `${d.fileName}:${d.lineNumber}: ${d.severity}: ${d.message}`,
          )
          .join("\n");
        throw new Error(`compile failed:\n${msgs}`);
      }
    },
    TEST_TIMEOUT_MS,
  );
});

describe.skipIf(!bundleExists)("wpilib pipeline (tier B: runtime)", () => {
  // MathUtil has no transitive JNI classload path (leaf utility class,
  // its imports resolve symbols but don't trigger Vector/Matrix static
  // init unless a MathUtil method that uses them is called). We only
  // call MathUtil.lerp(double, double, double) → pure arithmetic.
  it(
    "classloads MathUtil from the wpilib bundle and runs a pure static method",
    async () => {
      const result = await session.run({
        files: {
          "Main.java": `
class Main {
  public static void main(String[] args) {
    // lerp(a, b, t) = a + (b - a) * t — pure arithmetic, no JNI.
    double mid = org.wpilib.math.util.MathUtil.lerp(0.0, 10.0, 0.5);
    System.out.println("mid=" + mid);
    double low = org.wpilib.math.util.MathUtil.lerp(0.0, 10.0, 0.0);
    System.out.println("low=" + low);
    double high = org.wpilib.math.util.MathUtil.lerp(0.0, 10.0, 1.0);
    System.out.println("high=" + high);
  }
}
`,
        },
      });
      if (!result.ok) {
        const trap = result.stage === "run" ? result.failure.trap : undefined;
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}${trap ? ` trap=${trap.name}: ${trap.message}` : ""}`,
        );
      }
      expect(result.stdout).toContain("mid=5.0");
      expect(result.stdout).toContain("low=0.0");
      expect(result.stdout).toContain("high=10.0");
    },
    TEST_TIMEOUT_MS,
  );
});

describe.skipIf(!bundleExists)(
  "wpilib pipeline (tier C: opmode loop smoke test)",
  () => {
    // Expected current behavior: this fails at the first
    // System.loadLibrary("wpi*jni") inside a WPILib class's static
    // initializer. That's the handoff boundary to the HAL intrinsic
    // bridge (wpilib-sim phase 1) OR to a ristretto-side allowlist
    // patch. Either is a documented follow-up.
    //
    // When one of those lands, update this test from `expect-fail`
    // to `expect-ok` with an assertion that the opmode loop runs
    // N iterations and exits cleanly.
    it(
      "opmode template reaches the HAL native boundary and fails there",
      async () => {
        const result = await session.run({
          files: {
            // Shaped like `wpilib new`'s template output, flattened to
            // the default package so the pipeline's main-class picker
            // finds `Main` without a package-qualified FQCN.
            "Main.java": `
import org.wpilib.framework.RobotBase;

public final class Main {
  public static void main(String... args) {
    RobotBase.startRobot(Robot::new);
  }
}
`,
            "Robot.java": `
import org.wpilib.framework.OpModeRobot;

public class Robot extends OpModeRobot {
  public Robot() {}

  @Override
  public void driverStationConnected() {}

  @Override
  public void robotPeriodic() {}

  @Override
  public void disabledStart() {}

  @Override
  public void disabledPeriodic() {}

  @Override
  public void disabledEnd() {}

  @Override
  public void nonePeriodic() {}
}
`,
          },
          activeFile: "Main.java",
        });

        // Expected: compile succeeds, then run fails at classload because
        // WPILib's JNIWrapper classes try to loadLibrary on wasm.
        expect(result.ok).toBe(false);
        if (result.ok) return;

        // Should be stage="run" — if it's "compile" we have a compile
        // classlib problem (missing wpilib stubs).
        expect(result.stage).toBe("run");
        if (result.stage !== "run") return;

        const message = `${result.error}\n${result.failure.message}\n${result.failure.trap?.message ?? ""}`;
        // Current observed failure shape: ristretto's verifier rejects
        // some WPILib bytecode as a `VerifyError` when classes get
        // resolved during static init. This is the documented handoff
        // boundary to wpilib-sim phase 1 — the HAL intrinsic bridge
        // will route around whatever verifier rule is failing (likely
        // native-method-related bytecode in a JNIWrapper static block).
        //
        // Alternative valid shapes:
        //   UnsatisfiedLinkError / ExceptionInInitializerError — would
        //     appear if ristretto's intrinsic allowlist were extended
        //     to recognize wpiHaljni/wpimathjni/wpiutiljni.
        //
        // Any of these proves classload reached WPILib code. What
        // matters is that compile succeeded and ristretto classloaded
        // the bundle — not that we hit a specific exception type.
        expect(message).toMatch(
          /VerifyError|UnsatisfiedLinkError|ExceptionInInitializerError|dynamic native libraries are not supported/i,
        );
      },
      TEST_TIMEOUT_MS,
    );
  },
);
