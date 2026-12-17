/// <reference lib="webworker" />
// Same shared worker entry as the production code-runner. The only
// thing this file owns is byte-source resolution: Vite `?url` imports
// for teavm + ristretto, and a fetch against the dev server's
// __fixtures__ middleware for the JDK.

import teavmWasmUrl from "@week0/teavm-compiler/compiler.wasm.gz?url";
import teavmSdkUrl from "@week0/teavm-compiler/compile-classlib-teavm.bin.gz?url";
import coreUrl from "@week0/runtime/runtime.core.wasm?url";
import core2Url from "@week0/runtime/runtime.core2.wasm?url";
import core3Url from "@week0/runtime/runtime.core3.wasm?url";
import { CORES as coresManifest } from "@week0/runtime/cores.js";

// The JDK sha is resolved by fetching the staged-manifest.json endpoint
// (served by the dev Vite plugin from web/.cache/bundles/staged-manifest.json).
// Replaces the previous `JDK_PIN` import - content-addressed layout means
// shas live in the staged manifest, not a committed constant.
import { startExecutionWorker } from "@week0/execution/worker";
import { createInnerWorker } from "@week0/execution/spawn-inner";
import { buildPreopenTree, gunzip, parseTar } from "./bundles";

const coreUrls: Record<string, string> = {
  "runtime.core.wasm": coreUrl,
  "runtime.core2.wasm": core2Url,
  "runtime.core3.wasm": core3Url,
};

for (const name of coresManifest as readonly string[]) {
  if (!(name in coreUrls)) {
    throw new Error(
      `@week0/runtime emits "${name}" but packages/execution/dev/src/profiler.worker.ts has no ?url import for it - add one.`,
    );
  }
}

// Mirrors BUNDLES.jdk.mountPath from web/src/lib/bundles/manifest.ts.
const JDK_MOUNT_PATH = "/bundles/jdk";

async function fetchBytes(url: string, label: string): Promise<Uint8Array> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${label} fetch failed: ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

async function fetchAndGunzip(url: string, label: string): Promise<Uint8Array> {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${label} fetch failed: ${r.status}`);
  const stream = r.body.pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

startExecutionWorker({
  makeProviders: (post) => ({
    // compiler.wasm is gzipped on disk - decompress before handing to
    // loadTeavm(). The SDK classlib stays gzipped; TeaVM's setSdk()
    // decompresses it internally. Same split as web/src/lib/providers.ts.
    teavmWasm: () => fetchAndGunzip(teavmWasmUrl, "teavm wasm"),
    teavmSdk: () => fetchBytes(teavmSdkUrl, "teavm sdk"),
    ristrettoCoreNames: coresManifest as readonly string[],
    ristrettoCore: async (name) => {
      const url = coreUrls[name];
      if (!url) throw new Error(`unknown ristretto core: ${name}`);
      return WebAssembly.compileStreaming(fetch(url));
    },
    jdkPreopen: async () => {
      // Dev app's Vite middleware streams the tarball - we emit a
      // single "started" progress event so the UI can show a spinner
      // during the ~1 s gunzip + parse, then another when it's done.
      post({ type: "deps-progress", received: 0, total: null });
      const manifestRes = await fetch("/__fixtures__/staged-manifest.json");
      if (!manifestRes.ok) {
        throw new Error(
          `staged manifest fetch failed: ${manifestRes.status} - run \`just bundle-local\` to populate web/.cache/bundles/staged-manifest.json first.`,
        );
      }
      const manifest = (await manifestRes.json()) as { jdk?: string };
      const jdkSha = manifest.jdk;
      if (!jdkSha) {
        throw new Error(
          "staged manifest missing jdk sha - run `just bundle-local`.",
        );
      }
      const compressed = await fetchBytes(
        `/__fixtures__/jdk/${encodeURIComponent(jdkSha)}`,
        "jdk tarball",
      );
      post({
        type: "deps-progress",
        received: compressed.byteLength,
        total: compressed.byteLength,
      });
      const unpacked = await gunzip(compressed);
      const files = parseTar(unpacked);
      const tree = buildPreopenTree(files);
      return { mountPath: JDK_MOUNT_PATH, classpath: [], tree };
    },
  }),
  createInnerWorker,
});
