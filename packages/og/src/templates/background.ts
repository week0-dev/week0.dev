/// <reference path="../asset-queries.d.ts" />
// The card's background — the two bottom layers of the three-layer card
// stack. Content is layered on top in `card-shell.ts`.
//
// Layer 1: solid base color, lives on the shell's outer <div>.
// Layer 2: tile pattern at low opacity, absolutely positioned so we can
//          dim it independently (Satori ignores opacity on background
//          layers directly).
//
// Kept in its own file because this is the thing a human is most likely
// to want to swap out — a different pattern, a different tint, a dark-
// mode-only overlay. Everything else (fonts, prose sizing, layout) can
// stay put while this changes.

import tileFieldUrl from "@week0/assets/tile-field.svg?week0-binary";
import { el, type SatoriNode } from "../satori-node";
import { BACKGROUND, COLORS } from "../theme";

/** The solid color to paint as the card's base. Applied on the shell
 * container's `backgroundColor` so it fills the whole 1200×630 frame. */
export const baseBackgroundColor: string = COLORS.background;

/** The tile pattern layer. Drop this as the first child of the shell
 * container. Positioned absolutely, so it does not participate in the
 * content layout above it. */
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
