// Prose block for the card body. Thin wrapper around the shared
// markdown-to-satori renderer that fills in the theme defaults (colors,
// bullet tint, code background) so call sites only pick the font size.

import { el, type SatoriNode } from "../satori-node";
import { renderMarkdownNodes } from "../markdown/markdown-to-satori";
import { COLORS, SPACING, TYPE } from "../theme";

export function description(
  markdown: string,
  { size }: { size: number },
): SatoriNode {
  const nodes = renderMarkdownNodes(markdown, {
    color: COLORS.foregroundMuted,
    bulletColor: COLORS.logoBlue,
    codeBackground: COLORS.codeBackground,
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
