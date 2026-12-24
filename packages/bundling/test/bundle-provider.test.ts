import { describe, expect, it, beforeEach } from "vitest";
import { BundleProvider } from "../src/bundle-provider";

// Minimal fake IndexedDB that backs `@week0/offline/bundles`. We never
// actually exercise the gunzip/preopen path here - these tests are
// about the fetch-through + lock serialization behaviour. `getBundleFile`
// in offline/bundles.ts has a `typeof indexedDB === "undefined"` branch
// that skips IDB entirely; we take that path to keep the test minimal.
//
// The lock serialization test uses a stub `navigator.locks` because the
// Node vitest environment doesn't ship one.

const MANIFEST = {
  teavm: "0000000000",
  ristretto: "1111111111",
  jdk: "2222222222",
  "practice-field": "4444444444",
  models: "5555555555",
} as const;

describe("BundleProvider", () => {
  beforeEach(() => {
    // Ensure vitest's node env didn't stash an indexedDB from a prior test.
    delete (globalThis as { indexedDB?: unknown }).indexedDB;
  });

  describe("url + urlSync", () => {
    it("builds `/api/bundles/<kind>/<sha>/<file>` for a value source", async () => {
      const p = new BundleProvider({ kind: "value", manifest: MANIFEST });
      expect(await p.url("teavm", "compiler.wasm.gz")).toBe(
        "/api/bundles/teavm/0000000000/compiler.wasm.gz",
      );
      expect(p.urlSync("models", "Shared.glb")).toBe(
        "/api/bundles/models/5555555555/Shared.glb",
      );
    });

    it("url percent-encodes the file segment", async () => {
      const p = new BundleProvider({ kind: "value", manifest: MANIFEST });
      expect(await p.url("teavm", "has space.wasm")).toBe(
        "/api/bundles/teavm/0000000000/has%20space.wasm",
      );
    });

    it("urlSync throws for the endpoint source", () => {
      const p = new BundleProvider({ kind: "endpoint" });
      expect(() => p.urlSync("teavm", "x")).toThrow(/endpoint source/);
    });
  });

  describe("sha", () => {
    it("resolves from a value manifest", async () => {
      const p = new BundleProvider({ kind: "value", manifest: MANIFEST });
      expect(await p.sha("jdk")).toBe("2222222222");
    });

    it("fetches an endpoint manifest once + caches", async () => {
      let calls = 0;
      const fakeFetch = async (url: string): Promise<Response> => {
        expect(url).toBe("/api/bundles/manifest");
        calls++;
        return new Response(JSON.stringify(MANIFEST), { status: 200 });
      };
      const original = globalThis.fetch;
      globalThis.fetch = fakeFetch as typeof globalThis.fetch;
      try {
        const p = new BundleProvider({ kind: "endpoint" });
        expect(await p.sha("jdk")).toBe("2222222222");
        expect(await p.sha("ristretto")).toBe("1111111111");
        expect(calls).toBe(1);
      } finally {
        globalThis.fetch = original;
      }
    });
  });

  describe("cross-tab lock", () => {
    it("requests a lock keyed by (kind, sha, file) when navigator.locks exists", async () => {
      const lockNames: string[] = [];
      const fakeLocks = {
        request: async <T>(name: string, cb: () => Promise<T>): Promise<T> => {
          lockNames.push(name);
          return cb();
        },
      };

      const originalNav = (globalThis as { navigator?: unknown }).navigator;
      Object.defineProperty(globalThis, "navigator", {
        value: { locks: fakeLocks },
        configurable: true,
        writable: true,
      });
      const originalFetch = globalThis.fetch;
      globalThis.fetch = (async () =>
        new Response("ok", {
          status: 200,
          headers: { "content-type": "application/octet-stream" },
        })) as typeof globalThis.fetch;

      try {
        const p = new BundleProvider({ kind: "value", manifest: MANIFEST });
        await p.getFile("teavm", "compiler.wasm.gz");
        await p.getBundle("jdk");
        expect(lockNames).toEqual([
          "week0:bundle:teavm:0000000000:compiler.wasm.gz",
          "week0:bundle:jdk:2222222222:bundle.tar.gz",
        ]);
      } finally {
        globalThis.fetch = originalFetch;
        Object.defineProperty(globalThis, "navigator", {
          value: originalNav,
          configurable: true,
          writable: true,
        });
      }
    });

    it("skips the lock gracefully when navigator.locks is absent", async () => {
      const originalNav = (globalThis as { navigator?: unknown }).navigator;
      Object.defineProperty(globalThis, "navigator", {
        value: {},
        configurable: true,
        writable: true,
      });
      const originalFetch = globalThis.fetch;
      globalThis.fetch = (async () =>
        new Response("ok", {
          status: 200,
          headers: { "content-type": "application/octet-stream" },
        })) as typeof globalThis.fetch;
      try {
        const p = new BundleProvider({ kind: "value", manifest: MANIFEST });
        const result = await p.getFile("teavm", "compiler.wasm.gz");
        expect(result.bytes).toBeInstanceOf(Uint8Array);
      } finally {
        globalThis.fetch = originalFetch;
        Object.defineProperty(globalThis, "navigator", {
          value: originalNav,
          configurable: true,
          writable: true,
        });
      }
    });
  });

  describe("glueUrl", () => {
    // Distinct shas per test - the glue cache is module-scoped.
    const withFetch = async (
      fake: (url: string) => Response,
      body: (urls: string[]) => Promise<void>,
    ): Promise<void> => {
      const urls: string[] = [];
      const original = globalThis.fetch;
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return fake(String(input));
      }) as typeof globalThis.fetch;
      try {
        await body(urls);
      } finally {
        globalThis.fetch = original;
      }
    };

    it("serves glue from the wasm's sha, fetched once across providers", async () => {
      const manifest = { ...MANIFEST, ristretto: "aaaaaaaaaa" };
      await withFetch(
        () => new Response("export const x = 1;"),
        async (urls) => {
          const a = new BundleProvider({ kind: "value", manifest });
          const b = new BundleProvider({ kind: "value", manifest });
          const url = await a.toExecutionProviders().ristrettoGlueUrl();
          expect(url).toMatch(/^blob:/);
          expect(await b.toExecutionProviders().ristrettoGlueUrl()).toBe(url);
          expect(urls).toEqual([
            "/api/bundles/ristretto/aaaaaaaaaa/runtime.js",
          ]);
        },
      );
    });

    it("retries after a failed fetch", async () => {
      const manifest = { ...MANIFEST, teavm: "bbbbbbbbbb" };
      let ok = false;
      await withFetch(
        () =>
          ok
            ? new Response("export const x = 1;")
            : new Response("nope", { status: 503 }),
        async () => {
          const p = new BundleProvider({ kind: "value", manifest });
          const providers = p.toExecutionProviders();
          await expect(providers.teavmGlueUrl()).rejects.toThrow();
          ok = true;
          expect(await providers.teavmGlueUrl()).toMatch(/^blob:/);
        },
      );
    });
  });

  describe("toExecutionProviders", () => {
    it("returns the expected Providers shape", () => {
      const p = new BundleProvider({ kind: "value", manifest: MANIFEST });
      const providers = p.toExecutionProviders({
        libraries: ["practice-field"],
      });
      expect(typeof providers.teavmWasm).toBe("function");
      expect(typeof providers.teavmSdk).toBe("function");
      expect(typeof providers.ristrettoCore).toBe("function");
      expect(providers.ristrettoCoreNames.length).toBeGreaterThan(0);
      expect(typeof providers.jdkPreopen).toBe("function");
      expect(typeof providers.libraryPreopens).toBe("function");
    });

    it("omits libraryPreopens when the libraries array is empty", () => {
      const p = new BundleProvider({ kind: "value", manifest: MANIFEST });
      const providers = p.toExecutionProviders({ libraries: [] });
      expect(providers.libraryPreopens).toBeUndefined();
    });
  });
});
