// Pure types + key-format strings for KV. No I/O. Importable from
// either the Worker or Node without pulling in KVNamespace or the REST
// client. Having a single source of truth for "which prefixes live in
// our KV" makes collision audits trivial.

/** Shared KV namespace ID. Lives in `web/wrangler.jsonc` under
 *  `kv_namespaces[0].id`; mirrored here so the Node-side REST client
 *  can reach KV without needing a committed secret. Same identifier
 *  across dev/preview/prod - we channel-key inside one namespace. */
export const KV_NAMESPACE_ID = "644df6cb7f4347c4b81ada39e859c635";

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
      "The JVM bytecode interpreter compiled to wasm - executes the Java classes produced by TeaVM inside the browser.",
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
      "First-party Java façade whose native methods are implemented as ristretto intrinsics - the lesson's robot sandbox.",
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

/** Shared R2 prefix that every bundle object lives under, without a
 *  trailing slash. Writers (`@week0/bundling`'s key constructors),
 *  readers (this file's `splitBundleKey`), and the delivery route
 *  (`web/src/routes/api/bundles/*`) all agree on this one string. */
export const BUNDLE_ROOT_PREFIX = "bundles";

/** Decode an R2 bundle key of the form `bundles/<kind>/<sha>/<file>`.
 *  Returns `null` when the key doesn't match (missing prefix, unknown
 *  kind, missing sha, or missing filename). Inverse of the URL builder
 *  in `BundleProvider.url` + the dev-server fn's R2 enumeration. */
export function splitBundleKey(
  key: string,
): { kind: BundleKind; sha: string; file: string } | null {
  const bundlePrefix = `${BUNDLE_ROOT_PREFIX}/`;
  if (!key.startsWith(bundlePrefix)) return null;
  const rest = key.slice(bundlePrefix.length);
  const firstSlash = rest.indexOf("/");
  if (firstSlash < 0) return null;
  const kind = rest.slice(0, firstSlash);
  if (!BUNDLE_KINDS.includes(kind as BundleKind)) return null;
  const secondSlash = rest.indexOf("/", firstSlash + 1);
  if (secondSlash < 0) return null;
  const sha = rest.slice(firstSlash + 1, secondSlash);
  const file = rest.slice(secondSlash + 1);
  if (!sha || !file) return null;
  return { kind: kind as BundleKind, sha, file };
}

// Prefix for OG image last-access timestamps. Kept here with the
// `bundles:` prefix so every KV key convention lives in one place -
// easier to audit for collisions.
export const OG_LAST_ACCESS_PREFIX = "og:lastAccess:";
