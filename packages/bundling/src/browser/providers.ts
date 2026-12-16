// Shared browser-side Providers factory. Builds the `Providers` object
// `@week0/execution` consumes:
//   - fetch URLs under /api/bundles/<kind>/<sha>/<file>
//   - gunzip the teavm compiler wasm
//   - compileStreaming each ristretto core
//   - delegate JDK + library preopen fetching to the caller (web uses
//     IndexedDB-cached `ensureBundle`; profiler app uses in-memory).
//
// The web app (`web/src/lib/providers.ts`) now collapses to a thin
// adapter that reads the manifest from sessionStorage and calls this.
//
// This module is browser-only — it uses DecompressionStream /
// WebAssembly.compileStreaming. The package.json exposes it under
// `./browser/providers`; the Node CLI never imports it.

// The `Providers` and `Preopen` types we construct here are defined in
// `@week0/execution`, but bundling can't depend on execution without
// creating a cycle (execution depends on bundling). Redeclaring the
// subset of the contract we need keeps both consumers in sync
// structurally: TypeScript's structural typing means `createBrowserProviders`
// still satisfies the shape execution's outer worker expects.
import type { BundleKind } from "@week0/kv/keys";
import { RUNTIME_WASM_CORES } from "../catalog";

type FsNode = { source: Uint8Array } | { dir: Record<string, FsNode> };

type Preopen = {
  mountPath: string;
  classpath: string[];
  tree: FsNode;
};

type Providers = {
  teavmWasm: () => Promise<Uint8Array | ArrayBuffer>;
  teavmSdk: () => Promise<Uint8Array | ArrayBuffer>;
  ristrettoCoreNames: readonly string[];
  ristrettoCore: (name: string) => Promise<WebAssembly.Module>;
  jdkPreopen: () => Promise<Preopen>;
  libraryPreopens?: () => Promise<readonly Preopen[]>;
};

export type BundleCache = (
  kind: BundleKind,
  opts: { onProgress?: (received: number, total: number | null) => void },
) => Promise<Preopen>;

export type BrowserProviderInputs = {
  /** Resolved sha per bundle for the current channel. Caller reads
   *  from SSR-injected sessionStorage (web/) or a /api/bundles/manifest
   *  fetch (worker boot path). */
  manifest: Record<BundleKind, string>;
  /** Called for the JDK + any libraries. The caller owns caching
   *  strategy — web/ uses IndexedDB via `ensureBundle`; the profiler
   *  app uses an in-memory stash. */
  bundleCache: BundleCache;
  /** Which library bundles to mount (wpilib, practice-field) in addition
   *  to the JDK. Order in the returned array is classpath order. */
  libraries?: readonly BundleKind[];
  onDepsProgress?: (received: number, total: number | null) => void;
};

export function createBrowserProviders(
  inputs: BrowserProviderInputs,
): Providers {
  const m = inputs.manifest;
  const teavmBase = `/api/bundles/teavm/${m.teavm}`;
  const ristrettoBase = `/api/bundles/ristretto/${m.ristretto}`;
  return {
    teavmWasm: async () => {
      // compiler.wasm is stored gzipped (level 9) so the browser pulls
      // ~1.6 MB instead of 4.9 MB; `loadTeavm()` wants raw wasm bytes,
      // so we decompress here. The classlib stays gzipped — TeaVM's
      // `setSdk()` decompresses it internally.
      const res = await fetch(`${teavmBase}/compiler.wasm.gz`);
      if (!res.ok || !res.body) {
        throw new Error(
          `teavm wasm fetch failed: ${res.status} ${res.statusText}`,
        );
      }
      return new Response(
        res.body.pipeThrough(new DecompressionStream("gzip")),
      ).arrayBuffer();
    },
    teavmSdk: () =>
      fetch(`${teavmBase}/compile-classlib-teavm.bin.gz`).then((r) =>
        r.arrayBuffer(),
      ),
    ristrettoCoreNames: RUNTIME_WASM_CORES,
    ristrettoCore: async (name: string) =>
      WebAssembly.compileStreaming(fetch(`${ristrettoBase}/${name}`)),
    jdkPreopen: () =>
      inputs.bundleCache("jdk", { onProgress: inputs.onDepsProgress }),
    libraryPreopens: inputs.libraries?.length
      ? async () =>
          Promise.all(
            inputs.libraries!.map((k) =>
              inputs.bundleCache(k, { onProgress: inputs.onDepsProgress }),
            ),
          )
      : undefined,
  };
}
