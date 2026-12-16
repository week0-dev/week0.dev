// Thin adapter over `@week0/offline/bundles`. The IDB plumbing moved
// into the shared `@week0/offline` package (phase 03); this module
// now owns only the glue that unpacks the raw tarball into a
// `BundlePreopen` the execution layer expects.
//
// Callers keep the pre-wave-3 signature: `ensureBundle(name, { onProgress })`
// returns a `BundlePreopen`.

import { getBundle } from "@week0/offline/bundles";
import type { FsNode } from "@week0/execution";
import { buildPreopenTree, gunzip, parseTar } from "@week0/execution/bundle";
import { logger } from "~/lib/logger";
import {
  RUNTIME_BUNDLE_SHAPES,
  readBundleSha,
  type BundleName,
} from "~/lib/bundles/manifest";

export { RUNTIME_BUNDLE_SHAPES } from "~/lib/bundles/manifest";
export type { BundleName } from "~/lib/bundles/manifest";

const log = logger.child({ scope: "bundles" });

export type BundlePreopen = {
  mountPath: string;
  classpath: string[];
  tree: FsNode;
};

export type FetchOptions = {
  onProgress?: (received: number, total: number | null) => void;
  priority?: "low" | "high" | "auto";
};

// In-memory (per-session) cache of the unpacked preopen tree. The
// underlying gzipped bytes live in IDB via `@week0/offline`; this map
// just avoids re-running gunzip+parseTar across repeated ensureBundle
// calls within the same page lifetime.
const inflight = new Map<BundleName, Promise<BundlePreopen>>();
const cached = new Map<BundleName, BundlePreopen>();

export function ensureBundle(
  name: BundleName,
  options?: FetchOptions,
): Promise<BundlePreopen> {
  const hit = cached.get(name);
  if (hit) return Promise.resolve(hit);
  const existing = inflight.get(name);
  if (existing) return existing;

  const p = (async () => {
    const entry = RUNTIME_BUNDLE_SHAPES[name];
    const sha = readBundleSha(name);
    const t0 = performance.now();
    log.info({ name, sha }, "fetching bundle");
    const compressed = await getBundle(entry.kind, sha, {
      onProgress: options?.onProgress,
      priority: options?.priority,
    });
    log.info(
      {
        name,
        bytes: compressed.length,
        ms: Math.round(performance.now() - t0),
      },
      "bundle bytes ready",
    );

    const t1 = performance.now();
    const unpacked = await gunzip(compressed);
    const files = parseTar(unpacked);
    const tree = buildPreopenTree(files);
    log.debug(
      {
        name,
        files: files.length,
        unpackedBytes: unpacked.length,
        ms: Math.round(performance.now() - t1),
      },
      "bundle tree built",
    );

    const result: BundlePreopen = {
      mountPath: entry.mountPath,
      classpath: entry.classpathJars.map((jar) => `${entry.mountPath}/${jar}`),
      tree,
    };
    cached.set(name, result);
    return result;
  })();
  inflight.set(name, p);
  p.catch(() => inflight.delete(name));
  return p;
}
