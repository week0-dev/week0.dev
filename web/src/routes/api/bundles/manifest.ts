// JSON manifest of current per-kind shas for the active channel.
// Two consumers:
//   - The web worker code path that can't read sessionStorage boots
//     by fetching this endpoint.
//   - The admin page may query to show current channels.
//   - The OfflineModal's DependenciesPanel reads `sizes` to render
//     per-kind byte counts without a client-side HEAD walk.
//
// Response is cached one minute - long enough that cold worker boots
// in the same minute share the read, short enough that `promote-prod`
// propagates within a minute.
//
// The channel comes from `env.BUNDLE_CHANNEL` (set in wrangler.jsonc -
// dev/preview = "preview", production = "prod").
//
// `sizes`: total bytes per bundle kind, summed across every file the
// `/api/bundles/$kind/$sha/$file` route whitelists. Looked up via
// `env.R2.head(key)` (cheap metadata-only request). Any kind whose
// files we can't HEAD (fresh preview channel entry, missing object,
// transient error) is omitted from `sizes` rather than crashing the
// whole response - consumers already degrade to "- MB" placeholders
// when a size is absent.

import { createFileRoute } from "@tanstack/solid-router";
import { kvFor } from "@week0/kv/worker";
import {
  BUNDLE_KINDS,
  BUNDLE_ROOT_PREFIX,
  type BundleKind,
  type Channel,
} from "@week0/kv/keys";
import { getEnv } from "~/server/env";

// Kept in sync with web/src/routes/api/bundles/$kind/$sha/$file.ts.
// Summing HEADs across these files produces the per-kind byte total
// shown in the DependenciesPanel.
//
// `models` is special - the set of `.glb` files isn't fixed; we
// enumerate them from R2 at HEAD time via listPrefix. Represented here
// as a sentinel empty array so the exhaustive Record keeps the
// type-level check honest; `sumSizes` has a models-specific branch.
const FILES_BY_KIND: Record<BundleKind, readonly string[]> = {
  teavm: [
    "compiler.wasm.gz",
    "compiler.wasm-runtime.js",
    "compile-classlib-teavm.bin.gz",
    "runtime-classlib-teavm.bin.gz",
  ],
  ristretto: [
    "runtime.core.wasm",
    "runtime.core2.wasm",
    "runtime.core3.wasm",
    "runtime.conditional-host-import-0.wasm",
  ],
  jdk: ["bundle.tar.gz"],
  wpilib: ["bundle.tar.gz"],
  "practice-field": ["bundle.tar.gz"],
  // Enumerated at HEAD time via `env.R2.list({ prefix })` - see sumSizes.
  models: [],
};

async function sumSizes(
  r2: R2Bucket,
  kind: BundleKind,
  sha: string,
): Promise<number | null> {
  // Models: enumerate `.glb` objects under the sha prefix - the file
  // list grows as the author adds `*.FCStd` sources, so a fixed
  // whitelist would go stale.
  if (kind === "models") {
    try {
      const listed = await r2.list({
        prefix: `${BUNDLE_ROOT_PREFIX}/models/${sha}/`,
      });
      if (listed.objects.length === 0) return null;
      return listed.objects.reduce((sum, obj) => sum + obj.size, 0);
    } catch {
      return null;
    }
  }

  let total = 0;
  for (const file of FILES_BY_KIND[kind]) {
    const key = `${BUNDLE_ROOT_PREFIX}/${kind}/${sha}/${file}`;
    let head: Awaited<ReturnType<R2Bucket["head"]>>;
    try {
      head = await r2.head(key);
    } catch {
      return null;
    }
    if (!head) return null;
    total += head.size;
  }
  return total;
}

type ManifestResponse = {
  // Per-kind shas, exhaustive.
  teavm: string;
  ristretto: string;
  jdk: string;
  wpilib: string;
  "practice-field": string;
  models: string;
  // Per-kind total byte counts. Keys may be absent when a HEAD lookup
  // failed; consumers must treat it as a partial record.
  sizes: Partial<Record<BundleKind, number>>;
};

const handler = async () => {
  const env = getEnv();
  const channel = (env.BUNDLE_CHANNEL ?? "preview") as Channel;
  const manifest = await kvFor(env.week0_kv).bundles.getManifest(channel);

  const sizeEntries = await Promise.all(
    BUNDLE_KINDS.map(async (kind) => {
      const size = await sumSizes(env.R2, kind, manifest[kind]);
      return [kind, size] as const;
    }),
  );
  const sizes: Partial<Record<BundleKind, number>> = {};
  for (const [kind, size] of sizeEntries) {
    if (size !== null) sizes[kind] = size;
  }

  const body: ManifestResponse = { ...manifest, sizes };
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=60",
    },
  });
};

export const Route = createFileRoute("/api/bundles/manifest")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
