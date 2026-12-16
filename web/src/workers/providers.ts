/// <reference lib="webworker" />
// Worker-side Providers factory. Workers can't read sessionStorage,
// so this wraps `createBrowserProviders` from `@week0/bundling` with a
// one-time `/api/bundles/manifest` fetch. The outer worker calls each
// Providers method lazily; by the time it hits one, the manifest
// promise has typically resolved during the teavm/ristretto warmup.

import type { Providers } from "@week0/execution";
import { createBrowserProviders } from "@week0/bundling/browser/providers";
import type { BundleKind } from "@week0/kv/keys";
import { ensureBundle } from "~/lib/bundles";
import type { BundleName } from "~/lib/bundles";
import { fetchWorkerManifest } from "~/workers/manifest";

function assertRuntimeBundleKind(kind: BundleKind): asserts kind is BundleName {
  if (kind === "teavm" || kind === "ristretto") {
    throw new Error(
      `createWorkerProviders.bundleCache called with non-runtime kind ${kind}`,
    );
  }
}

// Mirrors `RUNTIME_WASM_CORES` in `packages/bundling/src/catalog.ts`.
// The outer worker reads `ristrettoCoreNames` synchronously (before
// the manifest arrives) to decide how many compileStreaming calls to
// fan out, so we carry the names inline here.
const RUNTIME_WASM_CORES: readonly string[] = [
  "runtime.core.wasm",
  "runtime.core2.wasm",
  "runtime.core3.wasm",
  "runtime.conditional-host-import-0.wasm",
];

export type WorkerProviderOptions = {
  onDepsProgress?: (received: number, total: number | null) => void;
  libraries?: readonly BundleKind[];
};

export function createWorkerProviders(
  options: WorkerProviderOptions = {},
): Providers {
  const delegateP: Promise<Providers> = fetchWorkerManifest().then((manifest) =>
    createBrowserProviders({
      manifest,
      bundleCache: (kind, opts) => {
        assertRuntimeBundleKind(kind);
        return ensureBundle(kind, { onProgress: opts.onProgress });
      },
      libraries: options.libraries,
      onDepsProgress: options.onDepsProgress,
    }),
  );

  return {
    teavmWasm: async () => (await delegateP).teavmWasm(),
    teavmSdk: async () => (await delegateP).teavmSdk(),
    ristrettoCoreNames: RUNTIME_WASM_CORES,
    ristrettoCore: async (name) => (await delegateP).ristrettoCore(name),
    jdkPreopen: async () => (await delegateP).jdkPreopen(),
    libraryPreopens: options.libraries?.length
      ? async () => {
          const d = await delegateP;
          return d.libraryPreopens ? d.libraryPreopens() : [];
        }
      : undefined,
  };
}
