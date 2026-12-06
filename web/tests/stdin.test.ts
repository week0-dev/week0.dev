// Interactive stdin — Scanner echo. Verifies that the Rust `HostStdin`
// bridge, the WIT `read-stdin` async host import, and the TS session's
// stdin queue all cooperate end-to-end: the guest actually suspends
// (JSPI) until the test pushes bytes, then resumes and prints them.
//
// Cold-run cost is the same ~140MB JDK fetch as `pipeline.test.ts`;
// cached byte sources share the same fixtures helper.

import { describe, it, expect, beforeAll } from "vitest";

import { createSession, type Providers } from "@learnrobotics/execution";
import {
  CORE_NAMES,
  readTeavmSdk,
  readTeavmWasm,
  readRistrettoCore,
  readJdkTarball,
  jdkPreopenFixture,
} from "./fixtures/jdk-cache";

const TEST_TIMEOUT_MS = 180_000;

let providers: Providers;

beforeAll(async () => {
  const [teavm, sdk] = await Promise.all([
    readTeavmWasm(),
    readTeavmSdk(),
    readJdkTarball(),
  ]);
  providers = {
    teavmWasm: async () => teavm,
    teavmSdk: async () => sdk,
    ristrettoCoreNames: CORE_NAMES,
    ristrettoCore: readRistrettoCore,
    jdkPreopen: jdkPreopenFixture,
  };
}, TEST_TIMEOUT_MS);

describe("interactive stdin", () => {
  it(
    "fires stdin-requested once and echoes a line pushed from the host",
    async () => {
      const session = await createSession({ providers });
      let requestedCount = 0;
      session.onStdinRequested(() => {
        requestedCount += 1;
        // Deliver a line only after the guest has suspended inside
        // `read-stdin`. If JSPI isn't actually yielding, this push
        // would arrive too late and the test would time out.
        session.pushStdin(new TextEncoder().encode("learnrobotics\n"));
      });
      // Using single-byte System.in.read rather than java.util.Scanner —
      // teavm's compile-time classlib is a stripped subset that omits
      // Scanner, but the ristretto runtime's JDK (used at execution)
      // does have Scanner for real lessons. This keeps the test
      // independent of teavm classlib scope and avoids BufferedReader
      // issuing multiple reads to fill its internal buffer.
      const result = await session.run({
        files: {
          "Main.java": `class Main {
  public static void main(String[] args) throws Exception {
    StringBuilder sb = new StringBuilder();
    int c;
    while ((c = System.in.read()) != -1 && c != (int) '\\n') {
      sb.append((char) c);
    }
    System.out.println("echo: " + sb.toString());
  }
}
`,
        },
      });
      session.dispose();

      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      expect(result.stdout).toContain("echo: learnrobotics");
      expect(requestedCount).toBe(1);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "suspends the guest when stdin is empty and resumes when bytes arrive later",
    async () => {
      const session = await createSession({ providers });
      session.onStdinRequested(() => {
        // Deliver AFTER a macrotask so the guest has actually
        // entered `read-stdin` and the host-side Promise is parked.
        // If JSPI suspension isn't working, this push arrives too
        // late and the test times out.
        setTimeout(() => {
          session.pushStdin(new TextEncoder().encode("delayed\n"));
        }, 50);
      });
      const result = await session.run({
        files: {
          "Main.java": `class Main {
  public static void main(String[] args) throws Exception {
    StringBuilder sb = new StringBuilder();
    int c;
    while ((c = System.in.read()) != -1 && c != (int) '\\n') {
      sb.append((char) c);
    }
    System.out.println("got: " + sb.toString());
  }
}
`,
        },
      });
      session.dispose();
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      expect(result.stdout).toContain("got: delayed");
    },
    TEST_TIMEOUT_MS,
  );
});
