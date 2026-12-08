# TransparencyLogEntry

- **Source:** packages/ui/src/TransparencyLogEntry/TransparencyLogEntry.tsx
- **Story:**
  packages/ui/src/TransparencyLogEntry/TransparencyLogEntry.stories.tsx
- **Public export:** `TransparencyLogEntry`
- **Variant axis (if any):** single composition — one Figma component, body-text
  slot varies

## Variants

### default

- **Figma frame label:** default
- **Approximate pixel size:** 640 × 72
- **Copy / text:**
  - date (monospace, tabular): `2026-12-01`
  - title: `Extracted packages/ui`
  - body (prose, may contain `<code>` inline spans):
    `Moved the headless components from code(web/src/components) into the code(@week0/ui) workspace package so both code(web/) and code(content/) can import the same primitives.`
- **Colors (palette role names, NOT hex):**
  - date text: `app.foregroundSubtle`
  - title text: `app.foreground`
  - body text: `app.foregroundMuted`
  - inline `<code>` spans in body: inherit `app.foregroundMuted` (no separate
    role applied by this component)
- **Icons / vectors:** none
- **Notes:** rendered as an `<li>`, so it's expected to live inside a `<ul>`
  (the "Multiple" story uses `ul.space-y-4`). Top row is
  `flex flex-wrap items-baseline gap-x-3`: date and title share a baseline with
  12px horizontal gap. Date is `font-mono text-xs tabular-nums`; title is
  `font-medium`. Body sits below with `space-y-1` (4px) separation. Use
  `YYYY-MM-DD` for the date; the `<time datetime>` attribute matches the visible
  text.

## Public shape

Props (name — type — description):

- `date` — `string` (required) — ISO `YYYY-MM-DD`; renders verbatim and
  populates `<time datetime>`
- `title` — `string` (required) — short headline for the entry
- `children` — `JSX.Element` (required) — prose body; may contain inline
  elements (e.g. `<code>`, `<a>`)
