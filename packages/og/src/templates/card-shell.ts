// 1200×630 card frame — the composition every card goes through.
//
// Three layers, bottom-up:
//   1. Solid base color (on the shell container).
//   2. Tile pattern at low opacity (./background.ts).
//   3. Content: top row, then the heading block + body stacked in the
//      remaining vertical space.
//
// Layout only. Colors, sizes, and tile params live in ../theme.ts; the
// repeated pieces (background, top row, kicker/title/breadcrumb,
// description) live in their own files next to this one. If you came
// here to tweak colors or spacing, you want ../theme.ts, not here.

import { el, type SatoriNode } from "../satori-node";
import { FONT_FAMILIES, SPACING, TYPE } from "../theme";
import { baseBackgroundColor, tileLayer } from "./background";
import { topRow } from "./top-row";
import { breadcrumb, kicker, title } from "./typography";
import { description } from "./description";

export type CardShellProps = {
  /** Big heading. Omitted for the home card — the top-row wordmark
   *  already names the site, so repeating it as a title is redundant.
   *  Everything else (lesson, unit) gets one. */
  title?: string;
  /** Markdown — paragraphs + unordered lists + inline strong/em/code
   *  are rendered; anything else collapses to its text content. */
  description: string;
  /** Tiny uppercase label above the title (e.g. "Lesson", "Unit").
   *  Omitted for the site-level home card. */
  kicker?: string;
  /** Small muted line between the kicker and the title. Used on lesson
   *  cards to situate the lesson inside its unit/chapter. */
  breadcrumb?: string;
};

function headingBlock(props: CardShellProps): SatoriNode | undefined {
  if (!props.title) return undefined;
  const rows: SatoriNode[] = [];
  if (props.kicker) rows.push(kicker(props.kicker));
  if (props.breadcrumb) rows.push(breadcrumb(props.breadcrumb));
  rows.push(title(props.title));
  if (rows.length === 1) return rows[0];
  return el(
    "div",
    {
      display: "flex",
      flexDirection: "column",
      gap: SPACING.headingGap,
    },
    rows,
  );
}

export function CardShell(props: CardShellProps): SatoriNode {
  const heading = headingBlock(props);
  const bodyChildren: SatoriNode[] = heading
    ? [heading, description(props.description, { size: TYPE.body })]
    : // No title → description is the hero; size it up.
      [description(props.description, { size: TYPE.bodySolo })];
  return el(
    "div",
    {
      position: "relative",
      width: "1200px",
      height: "630px",
      display: "flex",
      backgroundColor: baseBackgroundColor,
      fontFamily: FONT_FAMILIES.prose,
    },
    [
      tileLayer(),
      el(
        "div",
        {
          position: "relative",
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          padding: SPACING.padding,
        },
        [
          topRow(),
          el(
            "div",
            {
              display: "flex",
              flexDirection: "column",
              flexGrow: 1,
              justifyContent: "center",
              gap: SPACING.bodyGap,
            },
            bodyChildren,
          ),
        ],
      ),
    ],
  );
}
