// Where authoring scripts write + read intermediate artifacts. One answer
// for both local and CI so the pipeline is location-stable.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function pkgRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "..");
}

export function distDir(): string {
  return join(pkgRoot(), "dist");
}

export function bundleDistPath(kind: string, sha: string): string {
  return join(distDir(), kind, sha, "bundle.tar.gz");
}

// Teavm's staged artifacts have to land where the web package imports them
// from (`@week0/teavm-compiler/<file>`), so we write into that
// package's dist regardless of where the CLI runs.
export function teavmStageDir(): string {
  // packages/bundling → packages/webassembly/teavm-compiler/dist
  return join(pkgRoot(), "..", "webassembly", "teavm-compiler", "dist");
}

// The jco transpile step (`packages/webassembly/runtime/scripts/build.mjs`)
// writes cores + the JS shim here. Both `upload-ristretto` (source) and
// `stage-ristretto` (destination) target this directory, and `seed-local`
// reads cores out of it into miniflare.
export function runtimeDistDir(): string {
  // packages/bundling → packages/webassembly/runtime/dist
  return join(pkgRoot(), "..", "webassembly", "runtime", "dist");
}

// Repo-root path to the `web/.cache/bundles/` directory that holds the
// local cache + the `staged-manifest.json` Node tests read. Lives in
// one place so both seeding and consuming code agree.
export function webBundleCacheDir(): string {
  return resolve(pkgRoot(), "..", "..", "web", ".cache", "bundles");
}

/** Path to the Node-tests manifest. Rewritten by `bundle-local` + each
 *  `stage-*` command — never committed. */
export function stagedManifestPath(): string {
  return join(webBundleCacheDir(), "staged-manifest.json");
}
