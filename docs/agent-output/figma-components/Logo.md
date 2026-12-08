# Logo

- **Source:** packages/ui/src/Logo/Logo.tsx
- **Story:** packages/ui/src/Logo/Logo.stories.tsx
- **Public export:** `Logo`
- **Variant axis (if any):** `opaque` with values transparent | opaque

## Variants

### transparent

- **Figma frame label:** transparent
- **Approximate pixel size:** 384 × 85 (matches `w-96` story — svg viewBox
  576×128)
- **Copy / text:**
  - full wordmark, single line: `week0.dev`
- **Colors (palette role names, NOT hex):**
  - "week" letters: `accent.primary`
  - "0" letter: `accent.danger`
  - ".dev" letters: `app.foreground` (currentColor)
  - background: transparent
- **Icons / vectors:** inline SVG text, no paths. viewBox `0 0 576 128`. Single
  `<text x="16" y="96">` broken into three `<tspan>`s in order: "week", "0",
  ".dev".
- **Notes:** font-family
  `'Fira Code', ui-monospace, 'SF Mono', Menlo, Consolas, monospace`;
  font-weight 500; font-size 88. Convert text to outlines in Figma so Fira Code
  doesn't need to be installed.

### opaque

- **Figma frame label:** opaque
- **Approximate pixel size:** 400 × 101 (adds 8px padding + 8px radius container
  around the transparent svg)
- **Copy / text:** same as transparent
- **Colors (palette role names, NOT hex):**
  - container background: `app.background`
  - "week" letters: `accent.primary`
  - "0" letter: `accent.danger`
  - ".dev" letters: `app.foreground`
- **Icons / vectors:** same path data as transparent (same SVG), wrapped in a
  rounded rect.
- **Notes:** container is `rounded-lg` (8px corner radius) with `p-2` (8px
  padding). Use for the logo over non-palette backgrounds (photos, hero
  gradients).

## Public shape

Props (name — type — description):

- `class` — `string` (optional) — extra classes forwarded to the outer element
  (sizing)
- `opaque` — `boolean` (optional) — wraps the svg in a solid background chip
