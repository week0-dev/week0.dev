# LogoSquare

- **Source:** packages/ui/src/LogoSquare/LogoSquare.tsx
- **Story:** packages/ui/src/LogoSquare/LogoSquare.stories.tsx
- **Public export:** `LogoSquare`
- **Variant axis (if any):** `opaque` with values transparent | opaque

## Variants

### transparent

- **Figma frame label:** transparent
- **Approximate pixel size:** 256 × 256 (matches svg viewBox; story uses `w-64`)
- **Copy / text:**
  - two glyphs, centered: `w` then `0`
- **Colors (palette role names, NOT hex):**
  - "w": `accent.primary`
  - "0": `accent.danger`
  - background: transparent
- **Icons / vectors:** inline SVG text, no paths. viewBox `0 0 256 256`. Single
  `<text x="128" y="172" text-anchor="middle">` with two `<tspan>`s: "w" then
  "0".
- **Notes:** font-family
  `'Fira Code', ui-monospace, 'SF Mono', Menlo, Consolas, monospace`;
  font-weight 600; font-size 128. Baseline y=172, centered horizontally. Convert
  text to outlines in Figma.

### opaque

- **Figma frame label:** opaque
- **Approximate pixel size:** 272 × 272 (8px padding + 8px radius wrapper around
  transparent svg)
- **Copy / text:** same as transparent
- **Colors (palette role names, NOT hex):**
  - container background: `app.background`
  - "w": `accent.primary`
  - "0": `accent.danger`
- **Icons / vectors:** same text/tspans as transparent, inside a rounded rect.
- **Notes:** `rounded-lg` (8px corner radius), `p-2` (8px padding).
  Favicon/avatar form of the brand.

## Public shape

Props (name — type — description):

- `class` — `string` (optional) — extra classes forwarded to the outer element
  (sizing)
- `opaque` — `boolean` (optional) — wraps the svg in a solid background chip
