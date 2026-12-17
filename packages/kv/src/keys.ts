// Pure types + key-format strings for KV. No I/O. Importable from
// either the Worker or Node without pulling in KVNamespace or the REST
// client. Having a single source of truth for "which prefixes live in
// our KV" makes collision audits trivial.

export const CHANNELS = ["preview", "prod"] as const;
export type Channel = (typeof CHANNELS)[number];

export type BundleKind =
  "teavm" | "ristretto" | "jdk" | "wpilib" | "practice-field" | "models";

export const BUNDLE_KINDS: readonly BundleKind[] = [
  "teavm",
  "ristretto",
  "jdk",
  "wpilib",
  "practice-field",
  "models",
];

// Every bundle carries a humanName + humanDescription so the admin
// page, logs, and any future error surface can render something a
// non-maintainer understands. `humanName` is the short label shown in
// tables / headings; `humanDescription` is a one-sentence "what is
// this and why do we ship it" that explains the bundle's role to a
// human skimming /admin/bundles for the first time.
export type BundleMetadata = {
  humanName: string;
  humanDescription: string;
};

export const BUNDLE_METADATA: Record<BundleKind, BundleMetadata> = {
  teavm: {
    humanName: "TeaVM",
    humanDescription:
      "Java-to-wasm compiler (compiler.wasm + classlib bins) that turns lesson Java source into wasm the browser can run.",
  },
  ristretto: {
    humanName: "Ristretto runtime",
    humanDescription:
      "The JVM bytecode interpreter compiled to wasm — executes the Java classes produced by TeaVM inside the browser.",
  },
  jdk: {
    humanName: "JDK runtime image",
    humanDescription:
      "Trimmed Corretto runtime (java.base + jdk.zipfs) mounted into ristretto's WASI preopens as the bootstrap classpath.",
  },
  wpilib: {
    humanName: "WPILib",
    humanDescription:
      "FIRST Robotics control-system jars (wpilibj, wpimath, wpiutil, hal) that robot-focused lessons depend on.",
  },
  "practice-field": {
    humanName: "Practice field",
    humanDescription:
      "First-party Java façade whose native methods are implemented as ristretto intrinsics — the lesson's robot sandbox.",
  },
  models: {
    humanName: "3D models",
    humanDescription:
      "glTF (.glb) exports from the FreeCAD sources under packages/models/, rendered by @week0/3d-visualizations in lessons and dev routes.",
  },
};

export function bundleChannelKey(channel: Channel, kind: BundleKind): string {
  return `bundles:channels:${channel}:${kind}`;
}

// Prefix for OG image last-access timestamps. Kept here with the
// `bundles:` prefix so every KV key convention lives in one place —
// easier to audit for collisions.
export const OG_LAST_ACCESS_PREFIX = "og:lastAccess:";
