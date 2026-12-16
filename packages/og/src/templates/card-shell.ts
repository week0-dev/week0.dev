/// <reference path="../asset-queries.d.ts" />
// Shared 1200×630 card body. Dark background with a subtle grid
// overlay, three-color week0.dev logo top-left, italic-FIRST tagline
// top-right, big title, markdown-rendered description. Returns a
// plain Satori node tree so we don't carry a React dep.

import tileFieldUrl from "@week0/assets/tile-field.svg?week0-binary";
import { renderMarkdownNodes, type SatoriNode } from "../markdown-to-satori";

// Palette can't follow the theme at render time (Satori runs in a
// Worker, no CSS vars). These are concrete values matching the dark
// learnrobotics palette. Bump `TEMPLATE_VERSION` in ../cache-key.ts
// whenever any of these change so cached images invalidate.
const BG = "#121212";
const FG = "#FFFBFC";
const FG_MUTED = "#CBD2DA";
const FG_DIM = "#9099A4";
const LOGO_BLUE = "#58A6FF";
const LOGO_RED = "#EE2729";
const CODE_BG = "#1F242B";

const TAGLINE_SIZE = "32px";
const LOGO_SIZE = "60px";
const TITLE_SIZE = "72px";
const BODY_SIZE = 28;
// When the card has no title (home) the description IS the hero —
// render it noticeably larger so there's weight in the body region.
const BODY_SIZE_SOLO = 44;
const BODY_LINE_HEIGHT = 1.4;
// Tile background — kept visually subtle so prose dominates. Opacity
// lives on the layer div (Satori doesn't honor opacity on background
// layers directly). Smaller size than practice-field's 240 so the
// pattern reads as texture, not landscape.
const TILE_SIZE_PX = 180;
const TILE_OPACITY = 0.1;

type Node = SatoriNode;

const el = (
  type: string,
  style: Record<string, unknown>,
  children?: string | Node | (string | Node)[],
): Node => ({
  type,
  props: children === undefined ? { style } : { style, children },
});

function logoLockup(): Node {
  // Logo uses Fira Code to match the wordmark the site uses elsewhere
  // (see the SVG lockup in TopBar / LandingUnderDevelopment). IBM Plex
  // is the prose font; the lockup is deliberately monospaced.
  return el(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "baseline",
      fontFamily: "Fira Code",
      fontSize: LOGO_SIZE,
      fontWeight: 700,
    },
    [
      el("span", { display: "flex", color: LOGO_BLUE }, "week"),
      el("span", { display: "flex", color: LOGO_RED }, "0"),
      el("span", { display: "flex", color: FG }, ".dev"),
    ],
  );
}

function tagline(): Node {
  // "a free narrated guide to FIRST® programming" — FIRST italic, ® raised.
  // Satori honors verticalAlign on atomic inlines but older versions
  // ignore it, so we double up with a translateY so the registration
  // mark sits above the baseline regardless.
  return el(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "baseline",
      fontSize: TAGLINE_SIZE,
      fontWeight: 400,
      color: FG_MUTED,
    },
    [
      el("span", { display: "flex" }, "a free narrated guide to\u00a0"),
      el("span", { display: "flex", fontStyle: "italic" }, "FIRST"),
      el(
        "span",
        {
          display: "flex",
          fontSize: "18px",
          color: FG_DIM,
          transform: "translateY(-10px)",
        },
        "®",
      ),
      el("span", { display: "flex" }, " programming"),
    ],
  );
}

function topRow(): Node {
  return el(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    [logoLockup(), tagline()],
  );
}

function kicker(text: string): Node {
  return el(
    "div",
    {
      display: "flex",
      fontFamily: "Fira Code",
      fontSize: "20px",
      fontWeight: 500,
      letterSpacing: "0.15em",
      textTransform: "uppercase",
      color: FG_DIM,
    },
    text,
  );
}

function title(text: string): Node {
  return el(
    "div",
    {
      display: "flex",
      fontSize: TITLE_SIZE,
      fontWeight: 700,
      lineHeight: 1.05,
      letterSpacing: "-0.03em",
      color: FG,
    },
    text,
  );
}

function description(markdown: string, fontSize: number): Node {
  const nodes = renderMarkdownNodes(markdown, {
    color: FG_MUTED,
    bulletColor: LOGO_BLUE,
    codeBackground: CODE_BG,
    fontSize,
    lineHeight: BODY_LINE_HEIGHT,
    blockGap: 18,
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
};

export function CardShell(props: CardShellProps): Node {
  // Three layers:
  //   1. Solid dark base
  //   2. Tile pattern at low opacity (absolutely positioned so we can
  //      opacity-dim it; Satori ignores opacity on background layers).
  //   3. Content (logo + tagline + title + description) on top.
  const headingBlock: Node | undefined = props.title
    ? props.kicker
      ? el(
          "div",
          {
            display: "flex",
            flexDirection: "column",
            gap: "14px",
          },
          [kicker(props.kicker), title(props.title)],
        )
      : title(props.title)
    : undefined;
  const bodyChildren: Node[] = headingBlock
    ? [headingBlock, description(props.description, BODY_SIZE)]
    : // No title → description is the hero; size it up.
      [description(props.description, BODY_SIZE_SOLO)];
  return el(
    "div",
    {
      position: "relative",
      width: "1200px",
      height: "630px",
      display: "flex",
      backgroundColor: BG,
      color: FG,
      fontFamily: "IBM Plex Sans",
    },
    [
      // Layer 2: tile pattern. The SVG's lines run through the tile's
      // center (not its edges), so a perfect alignment leaves a
      // half-tile strip of empty space along every border. Nudge the
      // grid off-axis so the tile reads as texture rather than as a
      // framed wallpaper.
      el("div", {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        display: "flex",
        backgroundImage: `url("${tileFieldUrl}")`,
        backgroundRepeat: "repeat",
        backgroundSize: `${TILE_SIZE_PX}px ${TILE_SIZE_PX}px`,
        backgroundPosition: "-10% -20%",
        opacity: TILE_OPACITY,
      }),
      // Layer 3: content
      el(
        "div",
        {
          position: "relative",
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          padding: "68px 72px",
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
              gap: "32px",
            },
            bodyChildren,
          ),
        ],
      ),
    ],
  );
}
