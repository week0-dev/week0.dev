import satori from "satori";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm";
import { loadSatoriFonts } from "./fonts";
import type { SatoriNode } from "./node";

let resvgReady: Promise<void> | undefined;
function ensureResvg(): Promise<void> {
  if (!resvgReady) {
    resvgReady = initWasm(resvgWasm);
  }
  return resvgReady;
}

export async function renderToPng(
  node: SatoriNode,
  size: { width: number; height: number },
): Promise<Uint8Array> {
  const fonts = await loadSatoriFonts();
  // Satori types its input as a React node but accepts plain `{ type, props }`.
  const svg = await satori(node as Parameters<typeof satori>[0], {
    ...size,
    fonts: [...fonts],
  });
  await ensureResvg();
  return new Resvg(svg).render().asPng();
}
