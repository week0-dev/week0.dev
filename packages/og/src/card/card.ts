import { el, type SatoriNode } from "../satori/node";
import type { OgCardProps } from "../types";
import { tileLayer } from "./background";
import { description } from "./description";
import { header } from "./header";
import { heading, type HeadingText } from "./heading";
import { CARD_SIZE, COLORS, FONT_FAMILIES, SPACING, TYPE } from "./theme";

/** The whole card. Every kind shares this layout; only the heading differs. */
export function ogCard(props: OgCardProps): SatoriNode {
  const headingText = headingTextFor(props);

  // The description gets a bigger size when there's no heading above it.
  const body = headingText
    ? [
        heading(headingText),
        description(props.description, { size: TYPE.body }),
      ]
    : [description(props.description, { size: TYPE.bodySolo })];

  return el(
    "div",
    {
      position: "relative",
      width: `${CARD_SIZE.width}px`,
      height: `${CARD_SIZE.height}px`,
      display: "flex",
      backgroundColor: COLORS.background,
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
          header(),
          el(
            "div",
            {
              display: "flex",
              flexDirection: "column",
              flexGrow: 1,
              justifyContent: "center",
              gap: SPACING.bodyGap,
            },
            body,
          ),
        ],
      ),
    ],
  );
}

function headingTextFor(props: OgCardProps): HeadingText | undefined {
  switch (props.kind) {
    case "lesson":
      return {
        kicker: "Lesson",
        breadcrumb: `${props.unitTitle} - ${props.chapterTitle}`,
        title: props.title,
      };
    case "unit":
      return { kicker: "Unit", title: props.title };
    case "home":
      // The header's wordmark already names the site.
      return undefined;
  }
}
