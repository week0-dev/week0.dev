// Regression test for the Corretto compile-classlib fragment.
//
// teavm-javac ships a trimmed classlib that omits java.util.Scanner;
// we concat a Corretto-derived fragment onto compile-classlib-teavm.bin
// at stage time (see packages/bundling/src/commands/stage-teavm.ts). If
// that stage step silently skips the append (R2 key missing, gzip
// multi-member read broken, etc.), lessons using Scanner stop
// compiling. This test exercises the same staged blob the dev server
// loads, so a dev-server-visible regression fails here first.
import { describe, it, expect, beforeAll } from "vitest";

import { compileAndRun, type Providers } from "@week0/execution";
import { createNodeProviders } from "../fixtures/providers";

const TEST_TIMEOUT_MS = 180_000;

let providers: Providers;

beforeAll(async () => {
  providers = createNodeProviders();
  await Promise.all([
    providers.teavmWasm(),
    providers.teavmSdk(),
    providers.jdkPreopen(),
  ]);
}, TEST_TIMEOUT_MS);

describe("Corretto compile-classlib fragment", () => {
  it(
    "compiles source that imports java.util.Scanner",
    async () => {
      const result = await compileAndRun(
        {
          files: {
            "Main.java": `import java.util.Scanner;

class Main {
  public static void main(String[] args) {
    Scanner s = new Scanner("hello");
    System.out.println(s.next());
  }
}
`,
          },
        },
        providers,
      );
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} diagnostics=${JSON.stringify(
            "diagnostics" in result ? result.diagnostics : undefined,
          )} stdout=${result.stdout}`,
        );
      }
      expect(result.stdout).toContain("hello");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "finds Scanner methods on the Corretto stub (nextLine, nextInt, hasNext)",
    async () => {
      const result = await compileAndRun(
        {
          files: {
            "Main.java": `import java.util.Scanner;

class Main {
  public static void main(String[] args) {
    Scanner s = new Scanner("Alice 30");
    String name = s.next();
    int age = s.nextInt();
    System.out.println("Hi " + name + " age " + age + " more=" + s.hasNext());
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
      expect(result.stdout).toContain("Hi Alice age 30 more=false");
    },
    TEST_TIMEOUT_MS,
  );
});
