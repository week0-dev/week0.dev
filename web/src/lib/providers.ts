// Browser-side Providers for the compile/run pipeline. Hands Vite-resolved
// URLs for the teavm + ristretto artifacts and routes the JDK through
// ensureBundle — which caches bytes in IndexedDB, dedups inflight work, and
// now also caches the parsed preopen tree in-memory so re-runs skip
// gunzip + parseTar.

import teavmWasmUrl from "@week0/teavm-compiler/compiler.wasm?url";
import teavmSdkUrl from "@week0/teavm-compiler/compile-classlib-teavm.bin?url";
import coreUrl from "@week0/runtime/runtime.core.wasm?url";
import core2Url from "@week0/runtime/runtime.core2.wasm?url";
import core3Url from "@week0/runtime/runtime.core3.wasm?url";
import conditionalHostImport0Url from "@week0/runtime/runtime.conditional-host-import-0.wasm?url";
import { CORES as coresManifest } from "@week0/runtime/cores.js";

import { ensureBundle } from "~/lib/bundles";
import type { Providers } from "@week0/execution";

const coreUrls: Record<string, string> = {
  "runtime.core.wasm": coreUrl,
  "runtime.core2.wasm": core2Url,
  "runtime.core3.wasm": core3Url,
  "runtime.conditional-host-import-0.wasm": conditionalHostImport0Url,
};

// Build-time cross-check: if jco starts emitting a 4th core, the
// manifest will include it and the Vite `?url` table above will miss
// it. We catch that here at module load, not at instantiate time.
for (const name of coresManifest as readonly string[]) {
  if (!(name in coreUrls)) {
    throw new Error(
      `@week0/runtime emits "${name}" but web/src/lib/providers.ts has no ?url import for it — add one.`,
    );
  }
}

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

export function createBrowserProviders(
  options: BrowserProviderOptions = {},
): Providers {
  return {
    teavmWasm: () => fetch(teavmWasmUrl).then((r) => r.arrayBuffer()),
    teavmSdk: () => fetch(teavmSdkUrl).then((r) => r.arrayBuffer()),
    ristrettoCoreNames: coresManifest as readonly string[],
    ristrettoCore: async (name) => {
      const url = coreUrls[name];
      if (!url) throw new Error(`unknown core module: ${name}`);
      return WebAssembly.compileStreaming(fetch(url));
    },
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
