// Browser-side fixture for the pipeline test. All byte sources are
// served by the vitest dev server: the teavm and ristretto artifacts
// come through Vite `?url` imports (the exact same way the real worker
// loads them), and the JDK tarball comes from a dev-server plugin that
// reads web/.cache/bundles/ — mirroring the prod `/api/bundles/jdk/:pin`
// handler's shape without needing network.

import teavmWasmUrl from "@learnrobotics/teavm-compiler/compiler.wasm?url";
import teavmSdkUrl from "@learnrobotics/teavm-compiler/compile-classlib-teavm.bin?url";
import coreUrl from "@learnrobotics/runtime/runtime.core.wasm?url";
import core2Url from "@learnrobotics/runtime/runtime.core2.wasm?url";
import core3Url from "@learnrobotics/runtime/runtime.core3.wasm?url";
// Emitted by jco when `asyncImports` is set (our build has
// `read-stdin` in that list). If a future jco version drops this
// module, the CORES manifest guards against silent mismatch.
import conditionalHostImportUrl from "@learnrobotics/runtime/runtime.conditional-host-import-0.wasm?url";
import { CORES } from "@learnrobotics/runtime/cores.js";

export const CORE_NAMES = CORES;

import { JDK_PIN } from "@learnrobotics/bundling/pins";
import { BUNDLES } from "~/lib/bundles/manifest";
import { buildPreopenTree, type FsNode } from "~/lib/bundles/stage";
import { gunzip, parseTar } from "~/lib/bundles/tar";

const coreUrls: Record<string, string> = {
  "runtime.core.wasm": coreUrl,
  "runtime.core2.wasm": core2Url,
  "runtime.core3.wasm": core3Url,
  "runtime.conditional-host-import-0.wasm": conditionalHostImportUrl,
};

export async function readTeavmWasm(): Promise<Uint8Array> {
  const resp = await fetch(teavmWasmUrl);
  if (!resp.ok) throw new Error(`teavm wasm fetch failed: ${resp.status}`);
  return new Uint8Array(await resp.arrayBuffer());
}

export async function readTeavmSdk(): Promise<Uint8Array> {
  const resp = await fetch(teavmSdkUrl);
  if (!resp.ok) throw new Error(`teavm sdk fetch failed: ${resp.status}`);
  return new Uint8Array(await resp.arrayBuffer());
}

export async function readRistrettoCore(
  name: string,
): Promise<WebAssembly.Module> {
  const url = coreUrls[name];
  if (!url) throw new Error(`unknown ristretto core module: ${name}`);
  return WebAssembly.compileStreaming(fetch(url));
}

export async function readJdkTarball(): Promise<Uint8Array> {
  const resp = await fetch(`/__fixtures__/jdk/${encodeURIComponent(JDK_PIN)}`);
  if (!resp.ok) {
    throw new Error(
      `JDK fixture fetch failed: ${resp.status} ${await resp.text()}`,
    );
  }
  return new Uint8Array(await resp.arrayBuffer());
}

let jdkPromise:
  Promise<{ mountPath: string; classpath: string[]; tree: FsNode }> | undefined;

export function jdkPreopenFixture(): Promise<{
  mountPath: string;
  classpath: string[];
  tree: FsNode;
}> {
  if (!jdkPromise) {
    jdkPromise = (async () => {
      const entry = BUNDLES.jdk;
      const compressed = await readJdkTarball();
      const unpacked = await gunzip(compressed);
      const files = parseTar(unpacked);
      const tree = buildPreopenTree(files);
      return {
        mountPath: entry.mountPath,
        classpath: entry.classpathJars.map(
          (jar) => `${entry.mountPath}/${jar}`,
        ),
        tree,
      };
    })();
  }
  return jdkPromise;
}
