// Thin web adapter over `@week0/bundling/browser/providers`. Reads
// the per-kind shas from sessionStorage (SSR-injected in __root.tsx's
// loader) and delegates the fetch+decompress+compile plumbing to the
// factory in bundling. This file now owns only the sessionStorage
// read; the rest moved into bundling so the standalone profiler app
// can reuse the same providers.

import {
  createBrowserProviders,
  createModelResolver,
  type ModelResolver,
} from "@week0/bundling/browser/providers";
import type { BundleKind } from "@week0/kv/keys";
import { ensureBundle } from "~/lib/bundles";
import type { BundleName } from "~/lib/bundles";
import type { Providers } from "@week0/execution";

// Only three bundle kinds have the extracted-tarball → WASI-preopen
// shape ensureBundle produces (jdk + wpilib + practice-field). teavm
// and ristretto are wasm artifacts and go straight through fetch, so
// `bundleCache` should never be called for them. This guard keeps the
// cast honest.
function assertRuntimeBundleKind(kind: BundleKind): asserts kind is BundleName {
  if (kind === "teavm" || kind === "ristretto") {
    throw new Error(
      `createBrowserProvidersForWeb.bundleCache called with non-runtime kind ${kind}`,
    );
  }
}

export type BrowserProviderOptions = {
  onDepsProgress?: (received: number, total: number | null) => void;
  /** Additional non-JDK bundles (`wpilib`, `practice-field`) to mount
   *  at session start. Each name is a BundleKind. Order determines
   *  classpath ordering (deps first). */
  libraries?: readonly BundleKind[];
};

function readManifest(): Record<BundleKind, string> {
  const raw = globalThis.sessionStorage?.getItem("week0_bundles");
  if (!raw) {
    throw new Error(
      "week0_bundles missing from sessionStorage — SSR injection failed or the page was opened in a context without sessionStorage.",
    );
  }
  return JSON.parse(raw) as Record<BundleKind, string>;
}

export function createBrowserProvidersForWeb(
  options: BrowserProviderOptions = {},
): Providers {
  return createBrowserProviders({
    manifest: readManifest(),
    bundleCache: (kind, opts) => {
      assertRuntimeBundleKind(kind);
      return ensureBundle(kind, { onProgress: opts.onProgress });
    },
    libraries: options.libraries,
    onDepsProgress: options.onDepsProgress,
  });
}

// Back-compat alias — code-runner / code-sim / code-practice workers
// historically imported `createBrowserProviders` from this module. They
// still can; the module now just delegates to the shared factory.
export { createBrowserProvidersForWeb as createBrowserProviders };

/** Thin adapter over `@week0/bundling`'s `createModelResolver` that
 *  reads the models sha from the SSR-injected sessionStorage manifest.
 *  URL-only for now — the SW's `/api/bundles/*` handler already
 *  caches through IDB, so a plain `<img>`/`fetch(url)` gets offline
 *  support for free. Callers who want IDB-first blob URLs can call
 *  `getBundleFile("models", sha, filename)` from `@week0/offline`
 *  directly. */
export function createWebModelResolver(): ModelResolver {
  return createModelResolver({ manifest: readManifest() });
}
