// Prose block for the card body. Thin wrapper around the shared
// markdown renderer that fills in the theme defaults (colors, bullet
// tint, code styling) so call sites only pick the font size.

import { el, type SatoriNode } from "../satori/node";
import { renderMarkdownNodes } from "../satori/markdown";
import { COLORS, FONT_FAMILIES, SPACING, TYPE } from "./theme";

export function description(
  markdown: string,
  { size }: { size: number },
): SatoriNode {
  const nodes = renderMarkdownNodes(markdown, {
    color: COLORS.foregroundMuted,
    bulletColor: COLORS.logoBlue,
    codeBackground: COLORS.codeBackground,
    codeFontFamily: FONT_FAMILIES.mono,
    fontSize: size,
    lineHeight: TYPE.bodyLineHeight,
    blockGap: SPACING.markdownBlockGap,
  });

  return el(
    "div",
    {
      display: "flex",
      flexDirection: "column",
      gap: "14px",
    },
    nodes,
  );
}
