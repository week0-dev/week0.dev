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

export function bundleDistPath(kind: string, pin: string): string {
  return join(distDir(), kind, pin, "bundle.tar.gz");
}

// Teavm's staged artifacts have to land where the web package imports them
// from (`@week0/teavm-compiler/<file>`), so we write into that
// package's dist regardless of where the CLI runs.
export function teavmStageDir(): string {
  // packages/bundling → packages/webassembly/teavm-compiler/dist
  return join(pkgRoot(), "..", "webassembly", "teavm-compiler", "dist");
}
