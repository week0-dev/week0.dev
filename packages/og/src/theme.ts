// Design tokens for the OG card renderer. Everything that controls
// *how a card looks* (color, type size, spacing, background texture)
// lives here so a human iterating on the look doesn't have to read any
// layout code. Layout code reads from this file, never the other way.
//
// Values are concrete — Satori runs in a Worker with no CSS vars, so
// we can't track the site palette at render time. These approximate
// the dark learnrobotics palette.
//
// IMPORTANT: bump `TEMPLATE_VERSION` in ./cache-key.ts whenever you
// change anything here. The OG image for a given lesson is content-
// addressed by (props + template version); without a bump, R2 will
// keep serving the old image for every lesson that's already been
// generated.

export const COLORS = {
  background: "#121212",
  foreground: "#FFFBFC",
  foregroundMuted: "#CBD2DA",
  foregroundDim: "#9099A4",
  logoBlue: "#58A6FF",
  logoRed: "#EE2729",
  codeBackground: "#1F242B",
} as const;

export const TYPE = {
  logoSize: "60px",
  taglineSize: "32px",
  taglineRegSize: "18px",
  kickerSize: "20px",
  breadcrumbSize: "22px",
  titleSize: "72px",
  /** Body size with a visible title above it. */
  body: 28,
  /** Body size when the description is the hero (home card, no title). */
  bodySolo: 44,
  bodyLineHeight: 1.4,
  titleLineHeight: 1.05,
  /** Negative tracking used on the big title. */
  titleTracking: "-0.03em",
  /** Wide tracking used on the uppercase kicker. */
  kickerTracking: "0.15em",
} as const;

export const SPACING = {
  /** Outer card padding. */
  padding: "68px 72px",
  /** Gap between heading block and body block. */
  bodyGap: "32px",
  /** Gap between kicker, breadcrumb, and title inside the heading block. */
  headingGap: "14px",
  /** Gap between successive block-level markdown children. */
  markdownBlockGap: 18,
} as const;

/** Background tile pattern parameters. Kept visually subtle so prose
 * dominates. Opacity applies on the layer div (Satori ignores opacity
 * on background layers directly). */
export const BACKGROUND = {
  tileSize: 180,
  tileOpacity: 0.1,
  /** Offset the tile so its interior line-grid doesn't frame the card
   * with a half-tile strip along every edge — texture, not wallpaper. */
  tilePosition: "-10% -20%",
} as const;

export const FONT_FAMILIES = {
  prose: "IBM Plex Sans",
  mono: "Fira Code",
} as const;
