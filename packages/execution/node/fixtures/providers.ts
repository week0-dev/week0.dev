// Node-native Providers factory for the real compile/run pipeline.
//
// Reads teavm + ristretto wasm bytes from their workspace packages
// (via createRequire.resolve) and the JDK tarball from an on-disk
// cache. Targeted at vitest in Node mode and the standalone CLI -
// mirrors the browser worker's Providers contract so compileAndRun /
// createSession behave identically.
//
// Cache location: `<repo-root>/web/.cache/bundles/jdk-<sha>.tar.gz`
// by default (populated by `just bundle-local`). The JDK/practice-field
// shas are read from
// `<repo-root>/web/.cache/bundles/staged-manifest.json` rather than
// the deleted `*_PIN` constants; overridable via
// `BUNDLE_CACHE_DIR=/custom/path` + per-kind options below.

import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

import type { Preopen, Providers } from "@week0/execution";
import { buildPreopenTree, gunzip, parseTar } from "@week0/bundling";
import type { BundleKind } from "@week0/kv/keys";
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

function readStagedManifest(
  cacheDir: string,
): Partial<Record<BundleKind, string>> {
  const p = path.join(cacheDir, "staged-manifest.json");
  if (!existsSync(p)) return {};
  try {
    return JSON.parse(readFileSync(p, "utf8")) as Partial<
      Record<BundleKind, string>
    >;
  } catch {
    return {};
  }
}

function readShaOrThrow(cacheDir: string, kind: BundleKind): string {
  const manifest = readStagedManifest(cacheDir);
  const sha = manifest[kind];
  if (!sha) {
    throw new Error(
      `createNodeProviders: no sha for ${kind} in ${cacheDir}/staged-manifest.json. ` +
        `Run \`just bundle-local\` to populate it.`,
    );
  }
  return sha;
}

export type NodeProvidersOptions = {
  /** Override the directory holding `<kind>-<sha>.tar.gz` +
   *  `staged-manifest.json`. */
  jdkCacheDir?: string;
  /** Override the JDK sha explicitly. Default: read from
   *  `<cacheDir>/staged-manifest.json`. */
  jdkSha?: string;
  /**
   * Include the first-party `practice-field` bundle. Reads
   * `packages/bundling/dist/practice-field/current/bundle.tar.gz`
   * (produced by `pnpm tsx packages/bundling/bin/cli.ts
   * build-practice-field`). Defaults to false.
   */
  withPracticeField?: boolean;
};

/** Build a lazy Providers set - fetchers are called by createSession /
 *  compileAndRun on demand. Each fetcher memoises internally via the
 *  lazy promise pattern, so repeated calls reuse the same bytes. */
export function createNodeProviders(
  options: NodeProvidersOptions = {},
): Providers {
  const jdkCacheDir = options.jdkCacheDir ?? defaultBundleCacheDir();
  const withPracticeField = options.withPracticeField ?? false;

  let teavmWasmPromise: Promise<Uint8Array> | undefined;
  let teavmSdkPromise: Promise<Uint8Array> | undefined;
  let jdkPromise:
    | Promise<{ mountPath: string; classpath: string[]; tree: unknown }>
    | undefined;
  let practiceFieldPromise: Promise<Preopen> | undefined;
  const coreCache = new Map<string, Promise<WebAssembly.Module>>();

  async function loadPracticeFieldPreopen(): Promise<Preopen> {
    // Node fixtures look for the local build output; bundle-local's
    // staged cache only covers runtime (R2-source) kinds. practice-field
    // is first-party, so if you want it in tests you've built it.
    const here = path.dirname(fileURLToPath(import.meta.url));
    const bundlePath = path.resolve(
      here,
      "../../../..",
      "packages/bundling/dist/practice-field",
      "current",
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
    teavmGlueUrl: async () =>
      pathToFileURL(
        require.resolve("@week0/teavm-compiler/compiler.wasm-runtime.js"),
      ).href,
    ristrettoGlueUrl: async () =>
      pathToFileURL(require.resolve("@week0/runtime/runtime.js")).href,
    ristrettoCoreNames: CORES,
    ristrettoCore: (name) => {
      let p = coreCache.get(name);
      if (!p) {
        p = (async () => {
          const bytes = await readPkgFile(`@week0/runtime/${name}`);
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
          const jdkSha = options.jdkSha ?? readShaOrThrow(jdkCacheDir, "jdk");
          const tarPath = path.join(jdkCacheDir, `jdk-${jdkSha}.tar.gz`);
          if (!existsSync(tarPath)) {
            throw new Error(
              `JDK tarball not cached at ${tarPath}. ` +
                `Run \`just bundle-local\` to populate the cache.`,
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
    libraryPreopens: withPracticeField
      ? async () => {
          if (!practiceFieldPromise)
            practiceFieldPromise = loadPracticeFieldPreopen();
          return [await practiceFieldPromise];
        }
      : undefined,
  };
}
