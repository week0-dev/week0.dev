// Thin adapter over `@week0/offline/bundles`. The IDB plumbing moved
// into the shared `@week0/offline` package (phase 03); this module
// now owns only the glue that unpacks the raw tarball into a
// `BundlePreopen` the execution layer expects, plus the static
// per-kind shape config (mountPath + classpathJars + size estimates)
// that doesn't change with a sha bump.
//
// Callers keep the pre-wave-3 signature: `ensureBundle(name, { onProgress })`
// returns a `BundlePreopen`.

import { getBundle } from "@week0/offline/bundles";
import type { BundleKind } from "@week0/kv/keys";
import type { FsNode } from "@week0/execution";
import { buildPreopenTree, gunzip, parseTar } from "@week0/execution/bundle";
import { logger } from "~/lib/logger";

// Shape for runtime bundles (jdk, wpilib, practice-field) consumed by
// `ensureBundle`. Shas live in sessionStorage (`week0_bundles`,
// SSR-injected from KV), not here — this module now only encodes the
// static per-kind config (mountPath + classpathJars + size estimates)
// that doesn't change with a sha bump.

export type BundleManifestEntry = {
  kind: BundleKind;
  mountPath: string;
  // Paths inside mountPath to add to the ristretto classpath. JDK uses
  // java_home instead of classpath entries and leaves this empty.
  classpathJars: readonly string[];
  // Rough uncompressed size; informational, for progress UIs.
  approxBytes: number;
};

export const RUNTIME_BUNDLE_SHAPES: Record<
  "jdk" | "wpilib" | "practice-field",
  BundleManifestEntry
> = {
  jdk: {
    kind: "jdk",
    mountPath: "/bundles/jdk",
    classpathJars: [],
    approxBytes: 140 * 1024 * 1024,
  },
  wpilib: {
    kind: "wpilib",
    mountPath: "/bundles/wpilib",
    // Classpath order: wpiutil + hal are low-level; wpimath depends on
    // wpiutil; wpilibj depends on all three. Ristretto's classloader
    // walks the list in order, so leaf deps first keeps the first
    // resolution attempt hot.
    classpathJars: ["wpiutil.jar", "wpimath.jar", "hal.jar", "wpilibj.jar"],
    approxBytes: 30 * 1024 * 1024,
  },
  "practice-field": {
    kind: "practice-field",
    mountPath: "/bundles/practice-field",
    classpathJars: ["practice-field.jar"],
    // Tiny — classfiles only, no resources. Real size at build time
    // was ~0.9 KB raw / ~0.6 KB packed.
    approxBytes: 2 * 1024,
  },
};

/** Back-compat name — call sites still import `BundleName`. */
export type BundleName = keyof typeof RUNTIME_BUNDLE_SHAPES;

/** Read the SSR-injected sha for a runtime-bundle kind. Browser-only
 *  — Node tests read from `web/.cache/bundles/staged-manifest.json`
 *  instead (see `scripts/bundle-local.ts`). */
function readBundleSha(name: BundleName): string {
  const raw = globalThis.sessionStorage?.getItem("week0_bundles");
  if (!raw) {
    throw new Error(
      "week0_bundles missing from sessionStorage — the __root.tsx SSR injection did not run.",
    );
  }
  const map = JSON.parse(raw) as Record<string, string>;
  const sha = map[name];
  if (!sha) {
    throw new Error(`week0_bundles has no sha for kind="${name}".`);
  }
  return sha;
}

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
