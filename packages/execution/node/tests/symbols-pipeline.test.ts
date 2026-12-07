// End-to-end: drive the real teavm classlib through the session's
// `onClasslibNames` + `onClasslibEntries` hooks and the inner-worker's
// `"compiled"` event. Node mode; same providers + JDK cache as the
// other pipeline tests.

import { describe, it, expect, beforeAll } from "vitest";

import {
  compileAndRun,
  type Providers,
  type ClasslibEntryMetadata,
} from "@week0/execution";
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

describe("symbol-store hooks", () => {
  it(
    "fires onClasslibNames and onClasslibEntries at session init",
    async () => {
      let names: readonly string[] | undefined;
      let entries: readonly ClasslibEntryMetadata[] | undefined;
      const result = await compileAndRun(
        {
          files: {
            "Main.java": `class Main {
  public static void main(String[] args) {
    System.out.println("hi");
  }
}
`,
          },
        },
        providers,
        {
          onClasslibNames: (n) => {
            names = n;
          },
          onClasslibEntries: (e) => {
            entries = e;
          },
        },
      );
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      expect(names).toBeDefined();
      expect(entries).toBeDefined();
      if (!names || !entries) return;
      expect(names.length).toBeGreaterThan(100);
      // TeaVM's trimmed classlib includes java/lang/Object even if it
      // omits Scanner. Object is the floor — if that's missing, the
      // walker is broken.
      expect(names).toContain("java/lang/Object");
      // Entries should parse at the same cardinality (minus any
      // malformed stubs the walker might silently drop).
      expect(entries.length).toBeGreaterThan(names.length * 0.9);
      // Object has class kind.
      const objectEntry = entries.find(
        (e) => e.internalName === "java/lang/Object",
      );
      expect(objectEntry?.kind).toBe("class");
    },
    TEST_TIMEOUT_MS,
  );
});
