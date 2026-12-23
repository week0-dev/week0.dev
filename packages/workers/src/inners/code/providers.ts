/// <reference lib="webworker" />
// Worker-side Providers factory. Workers can't read sessionStorage, so
// the BundleProvider uses the `/api/bundles/manifest` endpoint source
// (one `fetch()` on first use, cached inside the provider).

import type { Providers } from "@week0/execution";
import { BundleProvider } from "@week0/bundling/provider";
import type { BundleKind } from "@week0/kv/keys";

export type WorkerProviderOptions = {
  onDepsProgress?: (received: number, total: number | null) => void;
  libraries?: readonly BundleKind[];
};

export function createWorkerProviders(
  options: WorkerProviderOptions = {},
): Providers {
  const provider = new BundleProvider({ kind: "endpoint" });
  return provider.toExecutionProviders({
    libraries: options.libraries,
    onDepsProgress: options.onDepsProgress,
  });
}
