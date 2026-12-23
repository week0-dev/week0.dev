import * as satoriModule from "satori";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm";
import { loadSatoriFonts } from "./fonts";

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
  const fonts = await loadSatoriFonts();
  const svg = await satori(node, {
    width: 1200,
    height: 630,
    fonts,
  });
  await ensureResvg();
  const png = new Resvg(svg).render().asPng();
  return png;
}
