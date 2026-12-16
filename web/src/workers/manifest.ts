// Worker-side manifest resolution. Workers don't have sessionStorage,
// so the outer-worker code path fetches `/api/bundles/manifest` on
// boot. Promise-caches so repeated calls inside one worker share the
// single request.
//
// Called by each `code-*.worker.ts` entrypoint when constructing its
// providers. The spec defaulted to this over the main-thread
// message-passing variant (simpler, one extra round trip per worker
// spawn, no init plumbing). See "Open question" in
// `docs/agent-output/bundling-changes.md`.

import type { BundleKind } from "@week0/kv/keys";

let cached: Promise<Record<BundleKind, string>> | undefined;

export function fetchWorkerManifest(): Promise<Record<BundleKind, string>> {
  if (!cached) {
    cached = fetch("/api/bundles/manifest").then((r) => {
      if (!r.ok) {
        throw new Error(
          `bundle manifest fetch failed: ${r.status} ${r.statusText}`,
        );
      }
      return r.json() as Promise<Record<BundleKind, string>>;
    });
    cached.catch(() => {
      cached = undefined;
    });
  }
  return cached;
}
