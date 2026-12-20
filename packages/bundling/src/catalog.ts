// Authoring catalogs: the pinned inputs each subcommand consumes. Pure
// data, no filesystem or network - imported by every subcommand so the
// list of things we mirror lives in one place.
//
// Note: after the KV-channel migration, this file no longer carries any
// `*_PIN` constants. Which sha is "current" for a channel lives in KV
// (`bundles:channels:{preview,prod}:<kind>`). Only the upstream-tracking
// version strings (JDK_VERSION, WPILIB_VERSION) remain here - they feed
// `source` URLs for Gradle, not consumer identity.
import { BUNDLE_ROOT_PREFIX } from "@week0/kv/keys";
import { bundleKey, R2_BUCKET } from "./key";

export { BUNDLE_ROOT_PREFIX, R2_BUCKET };

// Teavm artifacts are served flat under `bundles/teavm/<sha>/<file>`.
// Built locally from `vendor/teavm-javac` via `build-teavm` +
// `upload-teavm` (we no longer mirror teavm.org). Four files per
// upload.

export type TeavmFile = { name: string; contentType: string };

export const TEAVM_FILES: readonly TeavmFile[] = [
  { name: "compiler.wasm.gz", contentType: "application/gzip" },
  { name: "compiler.wasm-runtime.js", contentType: "application/javascript" },
  {
    name: "compile-classlib-teavm.bin.gz",
    contentType: "application/gzip",
  },
  {
    name: "runtime-classlib-teavm.bin.gz",
    contentType: "application/gzip",
  },
];

/** Content-addressed teavm key: `bundles/teavm/<sha>/<filename>`. */
export function teavmKey(sha: string, filename: string): string {
  return bundleKey({
    prefix: BUNDLE_ROOT_PREFIX,
    kind: "teavm",
    pin: sha,
    filename,
  });
}

// Ristretto runtime artifacts. Flat layout at
// `bundles/ristretto/<sha>/<file>` - mirrors the teavm pattern. Two
// populations:
//
//   - `.wasm` cores: fetched individually by the browser via
//     `/api/bundles/ristretto/<sha>/<core>.wasm` at run time.
//   - JS shim + manifest + .d.ts: imported at Vite build time from
//     `@week0/runtime/*` after `stage-ristretto` writes them into the
//     package's dist/. Not fetched by the browser at run time.
//
// Upload/stage both enumerate the full package dist/ dynamically so
// jco dep bumps (which can add auxiliary cores or .d.ts files) don't
// require a catalog edit. The fixed list below is only for pinning
// the files the *route handler* exposes to the browser.
export const RUNTIME_WASM_CORES: readonly string[] = [
  "runtime.core.wasm",
  "runtime.core2.wasm",
  "runtime.core3.wasm",
  "runtime.conditional-host-import-0.wasm",
];

/** Content-addressed ristretto key: `bundles/ristretto/<sha>/<filename>`. */
export function ristrettoKey(sha: string, filename: string): string {
  return bundleKey({
    prefix: BUNDLE_ROOT_PREFIX,
    kind: "ristretto",
    pin: sha,
    filename,
  });
}

/** Content-type to serve for a given runtime artifact filename. .wasm
 *  are served by the route handler; the rest are only pulled by
 *  stage-ristretto for inclusion in the package dist/. */
export function runtimeContentType(filename: string): string {
  if (filename.endsWith(".wasm")) return "application/wasm";
  if (filename.endsWith(".js")) return "application/javascript";
  if (filename.endsWith(".d.ts")) return "text/plain";
  return "application/octet-stream";
}

// Upstream-tracking version strings. These are NOT pins - the sha the
// Worker serves is in KV. These are just config the build commands
// use to construct Gradle source URLs + the WPILib build metadata.
export const JDK_VERSION = "25.0.5.1.2";
export const WPILIB_VERSION = "v2027.0.0-alpha-8-197-ge74d9b954";

// Corretto-derived compile classlib fragment. Built locally from the
// extracted java.base.jmod via `build-classlib-jdk`, uploaded to R2 by
// `upload-compile-classlib`, fetched by `stage-teavm` which concatenates
// it onto the teavm-provided compile-classlib-teavm.bin. Lives under
// the JDK's sha so promotion + eviction stay coupled to the JDK itself.
export const COMPILE_CLASSLIB_FILENAME = "classlib.bin.gz";
export function compileClasslibKey(jdkSha: string): string {
  return bundleKey({
    prefix: BUNDLE_ROOT_PREFIX,
    kind: "jdk",
    pin: jdkSha,
    filename: COMPILE_CLASSLIB_FILENAME,
  });
}

// Runtime bundles are single tar.gz per sha, served at
// `bundles/<kind>/<sha>/bundle.tar.gz` in the shared bucket.
export const JDK_SOURCE_URL = `https://corretto.aws/downloads/resources/${JDK_VERSION}/amazon-corretto-${JDK_VERSION}-linux-x64.tar.gz`;
// Files kept out of the extracted JDK. ristretto reads `release` for the
// JAVA_VERSION string and `lib/modules` as the bootstrap jimage.
export const JDK_KEEP: readonly string[] = ["release", "lib/modules"];

export type RuntimeBundle = {
  kind: "jdk" | "wpilib" | "practice-field";
  source: string;
  keep: readonly string[];
};

export const RUNTIME_BUNDLES: readonly RuntimeBundle[] = [
  { kind: "jdk", source: JDK_SOURCE_URL, keep: JDK_KEEP },
  // WPILib's `source` is a local path - the Gradle build runs out of the
  // vendored submodule, not an upstream URL. `keep` lists the jar basenames
  // that wind up in bundle.tar.gz; everything else (native .so/.dll, docs,
  // sources jars) is filtered during pack.
  {
    kind: "wpilib",
    source: "vendor/allwpilib",
    keep: ["wpilibj.jar", "wpimath.jar", "wpiutil.jar", "hal.jar"],
  },
  // First-party Gradle project. The Java surface declares `native` methods
  // (e.g. `dev.week0.practice.Robot.probe()`) that the runtime wasm
  // resolves through ConfigurationBuilder::intrinsic registrations in
  // `crates/runtime/src/component/intrinsics/practice_field.rs`.
  {
    kind: "practice-field",
    source: "packages/practice-field/java",
    keep: ["practice-field.jar"],
  },
];

/** Content-addressed runtime-bundle key: `bundles/<kind>/<sha>/bundle.tar.gz`. */
export function runtimeBundleKey(
  kind: string,
  sha: string,
  filename: string = "bundle.tar.gz",
): string {
  return bundleKey({
    prefix: BUNDLE_ROOT_PREFIX,
    kind,
    pin: sha,
    filename,
  });
}

// Models artifacts. Mirrors the teavm/ristretto per-file layout - each
// `.glb` is uploaded individually to
// `bundles/models/<sha>/<filename>.glb` where `<sha>` is the content
// hash of the full set of generated `.glb` files under
// `packages/models/generated/`.
//
// Unlike teavm (fixed filename list), the models set grows as new
// `*.FCStd` sources are added; `upload-models` enumerates the directory
// at publish time.
export const MODEL_CONTENT_TYPE = "model/gltf-binary";

/** Content-addressed models key: `bundles/models/<sha>/<filename>`. */
export function modelsKey(sha: string, filename: string): string {
  return bundleKey({
    prefix: BUNDLE_ROOT_PREFIX,
    kind: "models",
    pin: sha,
    filename,
  });
}
