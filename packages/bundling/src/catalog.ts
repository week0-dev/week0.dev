// Authoring catalogs: the pinned inputs each subcommand consumes. Pure
// data, no filesystem or network — imported by every subcommand so the
// list of things we mirror lives in one place.
import { bundleKey, R2_BUCKET } from "./key.ts";
import {
  JDK_PIN,
  JDK_VERSION,
  PRACTICE_FIELD_PIN,
  RUNTIME_PIN,
  TEAVM_PIN,
  WPILIB_PIN,
  WPILIB_VERSION,
} from "./pins.ts";

export { R2_BUCKET };

// Teavm artifacts are served flat under teavm/<pin>/<file>. This layout
// predates the runtime-bundle tar.gz pattern; keeping it avoids orphaning
// existing R2 objects. Built locally from `vendor/teavm-javac` via
// `build-teavm` + `upload-teavm` (we no longer mirror teavm.org).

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

export function teavmKey(filename: string): string {
  return bundleKey({ kind: "teavm", pin: TEAVM_PIN, filename });
}

// Ristretto runtime artifacts. Flat layout at `runtime/<pin>/<file>` —
// mirrors the teavm pattern. Two populations:
//
//   - `.wasm` cores: fetched individually by the browser via
//     `/api/bundles/runtime/<pin>/<core>.wasm` at run time.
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

export function runtimeKey(filename: string): string {
  return bundleKey({ kind: "runtime", pin: RUNTIME_PIN, filename });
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

// Corretto-derived compile classlib fragment. Built locally from the
// extracted java.base.jmod via `build-classlib-jdk`, uploaded to R2 by
// `upload-compile-classlib`, fetched by `stage-teavm` which concatenates
// it onto the teavm-provided compile-classlib-teavm.bin. Pinned to the
// JDK — a new Corretto drop bumps JDK_PIN and re-triggers upload.
export const COMPILE_CLASSLIB_FILENAME = "classlib.bin.gz";
export function compileClasslibKey(): string {
  return bundleKey({
    kind: "compile-classlib-corretto",
    pin: JDK_PIN,
    filename: COMPILE_CLASSLIB_FILENAME,
  });
}

// Runtime bundles are single tar.gz per pin, mounted into the browser's
// WASI preopen tree at <kind>/<pin>/bundle.tar.gz.
export const JDK_SOURCE_URL = `https://corretto.aws/downloads/resources/${JDK_VERSION}/amazon-corretto-${JDK_VERSION}-linux-x64.tar.gz`;
// Files kept out of the extracted JDK. ristretto reads `release` for the
// JAVA_VERSION string and `lib/modules` as the bootstrap jimage.
export const JDK_KEEP: readonly string[] = ["release", "lib/modules"];

export type RuntimeBundle = {
  kind: string;
  pin: string;
  source: string;
  keep: readonly string[];
};

export const RUNTIME_BUNDLES: readonly RuntimeBundle[] = [
  { kind: "jdk", pin: JDK_PIN, source: JDK_SOURCE_URL, keep: JDK_KEEP },
  // WPILib's `source` is a local path — the Gradle build runs out of the
  // vendored submodule, not an upstream URL. `keep` lists the jar basenames
  // that wind up in bundle.tar.gz; everything else (native .so/.dll, docs,
  // sources jars) is filtered during pack.
  {
    kind: "wpilib",
    pin: WPILIB_PIN,
    source: "vendor/allwpilib",
    keep: ["wpilibj.jar", "wpimath.jar", "wpiutil.jar", "hal.jar"],
  },
  // First-party Gradle project. The Java surface declares `native` methods
  // (e.g. `dev.week0.practice.Robot.probe()`) that the runtime wasm
  // resolves through ConfigurationBuilder::intrinsic registrations in
  // `crates/runtime/src/component/intrinsics/practice_field.rs`.
  {
    kind: "practice-field",
    pin: PRACTICE_FIELD_PIN,
    source: "packages/practice-field/java",
    keep: ["practice-field.jar"],
  },
];

export function runtimeBundleKey(
  kind: string,
  pin: string,
  filename: string = "bundle.tar.gz",
): string {
  return bundleKey({ prefix: "bundles", kind, pin, filename });
}

export {
  JDK_PIN,
  JDK_VERSION,
  PRACTICE_FIELD_PIN,
  RUNTIME_PIN,
  TEAVM_PIN,
  WPILIB_PIN,
  WPILIB_VERSION,
};
