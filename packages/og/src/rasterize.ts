/// <reference path="./asset-queries.d.ts" />
// Satori (object tree → SVG) + resvg-wasm (SVG → PNG) pipeline.
//
// resvg-wasm needs its wasm binary initialized exactly once per
// isolate. We memoize the init on a shared promise so concurrent
// cold invocations don't double-load the wasm. Fonts follow the same
// lazy-fetch-once pattern in ./fonts.

import * as satoriModule from "satori";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
// The Cloudflare Vite plugin compiles `.wasm` imports into a
// `WebAssembly.Module` available synchronously at module load. We
// never let a client bundle reach this file (consumers import it via
// a dynamic `await import("@week0/og/render")` from inside a server
// function) — so the "ESM integration for Wasm not supported" client
// warning only ever fires if someone accidentally static-imports this
// module. `initWasm` accepts a Module directly, no fetch needed.
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm";
import { loadOgFonts } from "./fonts";

// Satori ships as `export { satori as default, init }`. The `*` import
// surfaces both the default and named exports regardless of how
// different TS config combos interpret the default re-export.
const satori = (
  satoriModule as unknown as {
    default: (node: unknown, opts: unknown) => Promise<string>;
  }
).default;

let resvgReady: Promise<void> | undefined;
function ensureResvg(): Promise<void> {
  if (!resvgReady) {
    resvgReady = initWasm(resvgWasm as unknown as WebAssembly.Module);
  }
  return resvgReady;
}

export async function renderToPng(node: unknown): Promise<Uint8Array> {
  const fonts = await loadOgFonts();
  const svg = await satori(node, {
    width: 1200,
    height: 630,
    fonts,
  });
  await ensureResvg();
  const png = new Resvg(svg).render().asPng();
  return png;
}
