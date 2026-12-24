// Server-only: pulls in Satori, the resvg wasm and every card font. Import
// it dynamically, and keep client-bound code on the `@week0/og` entry.

import { ogCard } from "./card/card";
import { CARD_SIZE } from "./card/theme";
import { renderToPng } from "./satori/rasterize";
import type { OgCardProps } from "./types";

export function renderOgCard(props: OgCardProps): Promise<Uint8Array> {
  return renderToPng(ogCard(props), CARD_SIZE);
}
