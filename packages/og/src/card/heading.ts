// The heading block: the small uppercase kicker ("Lesson" / "Unit"),
// the breadcrumb beneath it on lesson cards ("Unit title - Chapter
// title"), and the big title.

import { el, type SatoriNode } from "../satori/node";
import { COLORS, FONT_FAMILIES, SPACING, TYPE } from "./theme";

function kicker(text: string): SatoriNode {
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

function breadcrumb(text: string): SatoriNode {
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

function title(text: string): SatoriNode {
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

export type HeadingText = {
  title: string;
  /** Tiny uppercase label above the title. */
  kicker: string;
  /** Small muted line between the kicker and the title. */
  breadcrumb?: string;
};

export function heading(text: HeadingText): SatoriNode {
  const rows = [kicker(text.kicker)];
  if (text.breadcrumb) rows.push(breadcrumb(text.breadcrumb));
  rows.push(title(text.title));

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
