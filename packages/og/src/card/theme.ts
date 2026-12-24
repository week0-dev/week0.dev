// These are all the constants used for theming, they don't get hashed so you
// have to change TEMPLATE_VERSION in `../cache-key.ts`.

export const CARD_SIZE = { width: 1200, height: 630 } as const;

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
  body: 30,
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
  padding: "68px 50px",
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
   * with a half-tile strip along every edge - texture, not wallpaper. */
  tilePosition: "-10% -20%",
} as const;

export const FONT_FAMILIES = {
  prose: "IBM Plex Sans",
  mono: "Fira Code",
} as const;
