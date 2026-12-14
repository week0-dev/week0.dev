// Pinned bundle catalog. `kind` + `pin` tuple must match what
// packages/bundling authoring has uploaded to R2, or the browser
// fetches a 404 at runtime. Pins are imported from
// @week0/bundling/pins (the single source of truth); bumping there
// updates authoring + consumer together.
//
// New bundle kinds (e.g. "wpilib", "command-based") go here. `mountPath`
// decides where in the WASI virtual FS the extracted tree lives; the Rust
// runtime treats `java_home` + `classpath` paths as preopen paths.

import { JDK_PIN, PRACTICE_FIELD_PIN, WPILIB_PIN } from "@week0/bundling/pins";

// Each bundle's `kind` is the R2 path segment AND the API route path
// segment (`/api/bundles/<kind>/<pin>`). Must match the `kind` in
// `packages/bundling/src/catalog.ts::RUNTIME_BUNDLES` byte-for-byte —
// otherwise the Worker queries a key the uploader never wrote.
export type BundleKind = "jdk" | "wpilib" | "practice-field";

export type BundleManifestEntry = {
  kind: BundleKind;
  pin: string;
  mountPath: string;
  // Paths inside mountPath to add to the ristretto classpath. JDK uses
  // java_home instead of classpath entries and leaves this empty.
  classpathJars: readonly string[];
  // Rough uncompressed size; informational, for progress UIs.
  approxBytes: number;
};

export const BUNDLES = {
  jdk: {
    kind: "jdk",
    pin: JDK_PIN,
    mountPath: "/bundles/jdk",
    classpathJars: [],
    approxBytes: 140 * 1024 * 1024,
  },
  wpilib: {
    kind: "wpilib",
    pin: WPILIB_PIN,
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
    pin: PRACTICE_FIELD_PIN,
    mountPath: "/bundles/practice-field",
    classpathJars: ["practice-field.jar"],
    // Tiny — classfiles only, no resources. Real size at build time
    // was ~0.9 KB raw / ~0.6 KB packed.
    approxBytes: 2 * 1024,
  },
} as const satisfies Record<string, BundleManifestEntry>;

export type BundleName = keyof typeof BUNDLES;

export function bundleEntry<N extends BundleName>(
  name: N,
): (typeof BUNDLES)[N] {
  return BUNDLES[name];
}
