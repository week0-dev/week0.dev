import tileFieldUrl from "@week0/assets/tile-field.svg?week0-binary";
import { el, type SatoriNode } from "../../satori-node";
import { BACKGROUND, COLORS } from "../../theme";

export const baseBackgroundColor: string = COLORS.background;

export function tileLayer(): SatoriNode {
  return el("div", {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    display: "flex",
    backgroundImage: `url("${tileFieldUrl}")`,
    backgroundRepeat: "repeat",
    backgroundSize: `${BACKGROUND.tileSize}px ${BACKGROUND.tileSize}px`,
    backgroundPosition: BACKGROUND.tilePosition,
    opacity: BACKGROUND.tileOpacity,
  });
}
