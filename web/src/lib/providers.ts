// Browser-side Providers for the compile/run pipeline. Both the teavm
// compiler artifacts and the ristretto runtime wasm cores are served
// from R2 under /api/bundles/<kind>/<pin>/<file> — presigned 302 in
// prod, miniflare-backed in local dev. Pins come from
// `@week0/bundling/pins` (browser-safe). JDK + library bundles route
// through ensureBundle, which caches bytes in IndexedDB, dedups
// inflight work, and also caches the parsed preopen tree in-memory so
// re-runs skip gunzip + parseTar.

import { RUNTIME_PIN, TEAVM_PIN } from "@week0/bundling/pins";

import { ensureBundle } from "~/lib/bundles";
import type { Providers } from "@week0/execution";

export type BrowserProviderOptions = {
  onDepsProgress?: (received: number, total: number | null) => void;
  /**
   * Additional bundles to mount at session start, beyond the JDK.
   * Each name must appear in `web/src/lib/bundles/manifest.ts`. Order
   * decides classpath ordering (deps first). Omit for lean Java
   * sessions that don't need WPILib.
   */
  libraries?: readonly import("~/lib/bundles").BundleName[];
};

const teavmBase = `/api/bundles/teavm/${TEAVM_PIN}`;
const runtimeBase = `/api/bundles/runtime/${RUNTIME_PIN}`;

// Kept in sync with RUNTIME_WASM_CORES in packages/bundling/src/catalog.ts
// and VALID_FILES in web/src/routes/api/bundles/runtime/$pin/$file.ts.
// If jco starts emitting a different set of cores, publish-ristretto
// will fail the build (the catalog validates against dist/) before
// anything reaches here.
const RISTRETTO_CORES: readonly string[] = [
  "runtime.core.wasm",
  "runtime.core2.wasm",
  "runtime.core3.wasm",
  "runtime.conditional-host-import-0.wasm",
];

export function createBrowserProviders(
  options: BrowserProviderOptions = {},
): Providers {
  return {
    teavmWasm: async () => {
      // compiler.wasm is stored gzipped (level 9) so the browser pulls
      // ~1.6 MB instead of 4.9 MB; `loadTeavm()` wants raw wasm bytes, so
      // we decompress here. The classlib below stays gzipped — TeaVM's
      // `setSdk()` decompresses it internally.
      const res = await fetch(`${teavmBase}/compiler.wasm.gz`);
      if (!res.ok || !res.body) {
        throw new Error(
          `teavm wasm fetch failed: ${res.status} ${res.statusText}`,
        );
      }
      const stream = res.body.pipeThrough(new DecompressionStream("gzip"));
      return new Response(stream).arrayBuffer();
    },
    teavmSdk: () =>
      fetch(`${teavmBase}/compile-classlib-teavm.bin.gz`).then((r) =>
        r.arrayBuffer(),
      ),
    ristrettoCoreNames: RISTRETTO_CORES,
    ristrettoCore: async (name) =>
      WebAssembly.compileStreaming(fetch(`${runtimeBase}/${name}`)),
    jdkPreopen: () =>
      ensureBundle("jdk", { onProgress: options.onDepsProgress }),
    libraryPreopens: options.libraries?.length
      ? async () => {
          // Fetch all library bundles in parallel, then return in the
          // caller-declared order so classpath ordering is stable.
          const resolved = await Promise.all(
            options.libraries!.map((name) =>
              ensureBundle(name, { onProgress: options.onDepsProgress }),
            ),
          );
          return resolved;
        }
      : undefined,
  };
}
