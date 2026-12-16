// Shape for runtime bundles (jdk, wpilib, practice-field) consumed by
// `ensureBundle`. Shas live in sessionStorage (`week0_bundles`,
// SSR-injected from KV), not here — this file now only encodes the
// static per-kind config (mountPath + classpathJars + size estimates)
// that doesn't change with a sha bump.

import type { BundleKind } from "@week0/kv/keys";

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

export function bundleEntry<N extends BundleName>(
  name: N,
): (typeof RUNTIME_BUNDLE_SHAPES)[N] {
  return RUNTIME_BUNDLE_SHAPES[name];
}

/** Read the SSR-injected sha for a runtime-bundle kind. Browser-only
 *  — Node tests read from `web/.cache/bundles/staged-manifest.json`
 *  instead (see `scripts/bundle-local.ts`). */
export function readBundleSha(name: BundleName): string {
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
