// Node-native Providers factory for the real compile/run pipeline.
//
// Reads teavm + ristretto wasm bytes from their workspace packages
// (via createRequire.resolve) and the JDK tarball from an on-disk
// cache. Targeted at vitest in Node mode and the standalone CLI —
// mirrors the browser worker's Providers contract so compileAndRun /
// createSession behave identically.
//
// Cache location: `<repo-root>/web/.cache/bundles/jdk-<pin>.tar.gz`
// by default (matches `just seed-local-r2`). Override with
// `BUNDLE_CACHE_DIR=/custom/path` or the `jdkCacheDir` option.

import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

import type { Preopen, Providers } from "@week0/execution";
import { buildPreopenTree, gunzip, parseTar } from "@week0/execution/bundle";
import { JDK_PIN, PRACTICE_FIELD_PIN, WPILIB_PIN } from "@week0/bundling/pins";
import { CORES } from "@week0/runtime/cores.js";

const require = createRequire(import.meta.url);

async function readPkgFile(spec: string): Promise<Uint8Array> {
  const resolved = require.resolve(spec);
  const buf = await readFile(resolved);
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

function defaultBundleCacheDir(): string {
  if (process.env.BUNDLE_CACHE_DIR) return process.env.BUNDLE_CACHE_DIR;
  // This file lives at packages/execution/node/fixtures/providers.ts,
  // so four levels up is the repo root.
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, "../../../..", "web/.cache/bundles");
}

export type NodeProvidersOptions = {
  /** Override the directory holding `jdk-<pin>.tar.gz`. */
  jdkCacheDir?: string;
  /** Override the JDK pin (default: `JDK_PIN` from @week0/bundling). */
  jdkPin?: string;
  /**
   * Include the WPILib bundle. Reads
   * `packages/bundling/dist/wpilib/<WPILIB_PIN>/bundle.tar.gz` (produced
   * by `just build-wpilib-bundle`). Defaults to false so legacy tests
   * stay JDK-only.
   */
  withWpilib?: boolean;
  /**
   * Include the first-party `practice-field` bundle. Reads
   * `packages/bundling/dist/practice-field/<PIN>/bundle.tar.gz`
   * (produced by `pnpm tsx packages/bundling/bin/cli.ts
   * build-practice-field`). Defaults to false.
   */
  withPracticeField?: boolean;
};

/** Build a lazy Providers set — fetchers are called by createSession /
 *  compileAndRun on demand. Each fetcher memoises internally via the
 *  lazy promise pattern, so repeated calls reuse the same bytes. */
export function createNodeProviders(
  options: NodeProvidersOptions = {},
): Providers {
  const jdkCacheDir = options.jdkCacheDir ?? defaultBundleCacheDir();
  const jdkPin = options.jdkPin ?? JDK_PIN;
  const withWpilib = options.withWpilib ?? false;
  const withPracticeField = options.withPracticeField ?? false;

  let teavmWasmPromise: Promise<Uint8Array> | undefined;
  let teavmSdkPromise: Promise<Uint8Array> | undefined;
  let jdkPromise:
    | Promise<{ mountPath: string; classpath: string[]; tree: unknown }>
    | undefined;
  let wpilibPromise: Promise<Preopen> | undefined;
  let practiceFieldPromise: Promise<Preopen> | undefined;
  const coreCache = new Map<string, Promise<WebAssembly.Module>>();

  async function loadPracticeFieldPreopen(): Promise<Preopen> {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const bundlePath = path.resolve(
      here,
      "../../../..",
      "packages/bundling/dist/practice-field",
      PRACTICE_FIELD_PIN,
      "bundle.tar.gz",
    );
    if (!existsSync(bundlePath)) {
      throw new Error(
        `practice-field bundle not found at ${bundlePath}. Run ` +
          `\`pnpm tsx packages/bundling/bin/cli.ts build-practice-field\` first.`,
      );
    }
    const buf = await readFile(bundlePath);
    const compressed = new Uint8Array(
      buf.buffer,
      buf.byteOffset,
      buf.byteLength,
    );
    const unpacked = await gunzip(compressed);
    const files = parseTar(unpacked);
    const tree = buildPreopenTree(files);
    return {
      mountPath: "/bundles/practice-field",
      classpath: ["/bundles/practice-field/practice-field.jar"],
      tree,
    };
  }

  async function loadWpilibPreopen(): Promise<Preopen> {
    // packages/execution/node/fixtures/providers.ts → repo root → packages/bundling
    const here = path.dirname(fileURLToPath(import.meta.url));
    const bundlePath = path.resolve(
      here,
      "../../../..",
      "packages/bundling/dist/wpilib",
      WPILIB_PIN,
      "bundle.tar.gz",
    );
    if (!existsSync(bundlePath)) {
      throw new Error(
        `WPILib bundle not found at ${bundlePath}. Run \`just build-wpilib-bundle\` first.`,
      );
    }
    const buf = await readFile(bundlePath);
    const compressed = new Uint8Array(
      buf.buffer,
      buf.byteOffset,
      buf.byteLength,
    );
    const unpacked = await gunzip(compressed);
    const files = parseTar(unpacked);
    const tree = buildPreopenTree(files);
    // Classpath order mirrors web/src/lib/bundles/manifest.ts:
    // wpiutil → wpimath → hal → wpilibj (deps-first).
    return {
      mountPath: "/bundles/wpilib",
      classpath: [
        "/bundles/wpilib/wpiutil.jar",
        "/bundles/wpilib/wpimath.jar",
        "/bundles/wpilib/hal.jar",
        "/bundles/wpilib/wpilibj.jar",
      ],
      tree,
    };
  }

  return {
    teavmWasm: () => {
      if (!teavmWasmPromise)
        teavmWasmPromise = readPkgFile(
          "@week0/teavm-compiler/compiler.wasm.gz",
        ).then((compressed) => {
          // compiler.wasm is stored gzipped on disk; loadTeavm() wants raw
          // bytes. Match the browser Providers' behavior (see
          // web/src/lib/providers.ts).
          const raw = gunzipSync(compressed);
          return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
        });
      return teavmWasmPromise;
    },
    teavmSdk: () => {
      if (!teavmSdkPromise)
        teavmSdkPromise = readPkgFile(
          "@week0/teavm-compiler/compile-classlib-teavm.bin.gz",
        );
      return teavmSdkPromise;
    },
    ristrettoCoreNames: CORES,
    ristrettoCore: (name) => {
      let p = coreCache.get(name);
      if (!p) {
        p = (async () => {
          const bytes = await readPkgFile(`@week0/runtime/${name}`);
          // Copy into a fresh ArrayBuffer so TS's structural narrowing
          // of BufferSource (which excludes SharedArrayBuffer-backed
          // views) is satisfied. Node's readFile returns a Buffer whose
          // .buffer is typed as ArrayBufferLike.
          const ab = new ArrayBuffer(bytes.byteLength);
          new Uint8Array(ab).set(bytes);
          return WebAssembly.compile(ab);
        })();
        coreCache.set(name, p);
      }
      return p;
    },
    jdkPreopen: () => {
      if (!jdkPromise) {
        jdkPromise = (async () => {
          const tarPath = path.join(jdkCacheDir, `jdk-${jdkPin}.tar.gz`);
          if (!existsSync(tarPath)) {
            throw new Error(
              `JDK tarball not cached at ${tarPath}. ` +
                `Run \`just seed-local-r2\` (or populate the cache another way) first.`,
            );
          }
          const buf = await readFile(tarPath);
          const compressed = new Uint8Array(
            buf.buffer,
            buf.byteOffset,
            buf.byteLength,
          );
          const unpacked = await gunzip(compressed);
          const files = parseTar(unpacked);
          const tree = buildPreopenTree(files);
          return {
            mountPath: "/bundles/jdk",
            classpath: [],
            tree,
          };
        })();
      }
      return jdkPromise as ReturnType<Providers["jdkPreopen"]>;
    },
    libraryPreopens:
      withWpilib || withPracticeField
        ? async () => {
            const preopens: Preopen[] = [];
            if (withWpilib) {
              if (!wpilibPromise) wpilibPromise = loadWpilibPreopen();
              preopens.push(await wpilibPromise);
            }
            if (withPracticeField) {
              if (!practiceFieldPromise)
                practiceFieldPromise = loadPracticeFieldPreopen();
              preopens.push(await practiceFieldPromise);
            }
            return preopens;
          }
        : undefined,
  };
}
