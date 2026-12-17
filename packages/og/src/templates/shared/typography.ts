// Typographic primitives used in the card body: the small uppercase
// kicker ("Lesson" / "Unit"), the optional breadcrumb that sits
// beneath the kicker on lesson cards ("Unit title · Chapter title"),
// and the big hero title.

import { el, type SatoriNode } from "../../satori-node";
import { COLORS, FONT_FAMILIES, TYPE } from "../../theme";

export function kicker(text: string): SatoriNode {
  return el(
    "div",
    {
      display: "flex",
      fontFamily: FONT_FAMILIES.mono,
      fontSize: TYPE.kickerSize,
      fontWeight: 500,
      letterSpacing: TYPE.kickerTracking,
      textTransform: "uppercase",
      color: COLORS.foregroundDim,
    },
    text,
  );
}

export function breadcrumb(text: string): SatoriNode {
  return el(
    "div",
    {
      display: "flex",
      fontSize: TYPE.breadcrumbSize,
      fontWeight: 400,
      color: COLORS.foregroundMuted,
    },
    text,
  );
}

export function title(text: string): SatoriNode {
  return el(
    "div",
    {
      display: "flex",
      fontSize: TYPE.titleSize,
      fontWeight: 700,
      lineHeight: TYPE.titleLineHeight,
      letterSpacing: TYPE.titleTracking,
      color: COLORS.foreground,
    },
    text,
  );
}
