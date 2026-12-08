# FIRST

- **Source:** packages/ui/src/FIRST/FIRST.tsx
- **Story:** packages/ui/src/FIRST/FIRST.stories.tsx
- **Public export:** `FIRST`, `FirstCopyright`
- **Variant axis (if any):** two separate components — `mark` (inline brand
  token) and `copyright` (full paragraph)

## Variants

### mark

- **Figma frame label:** mark
- **Approximate pixel size:** ~60 × 20 (depends on surrounding text size; inline
  run)
- **Copy / text:**
  - inline run: italic `FIRST` immediately followed by a non-italic `®`
    (superscript style)
- **Colors (palette role names, NOT hex):**
  - text: `app.foreground` (inherits from surrounding prose)
- **Icons / vectors:** none
- **Notes:** this is NOT a block — it's an inline text run meant to drop inside
  a paragraph. `FIRST` is italicized; the `®` is aria-hidden in the DOM
  (visual-only). Treat `®` as superscript if the Figma text style supports it.

### copyright

- **Figma frame label:** copyright
- **Approximate pixel size:** 640 × 56 (depends on wrap; the story uses
  `text-xs` so ~12px font)
- **Copy / text:**
  - full paragraph:
    `© 2026 For Inspiration and Recognition of Science and Technology (FIRST®). A 501(c)(3) nonprofit organization (EIN# 22-2990908). This course is not affiliated with or endorsed by FIRST®.`
- **Colors (palette role names, NOT hex):**
  - body text: `app.foregroundSubtle` (story applies
    `text-xs text-foreground-subtle`)
- **Icons / vectors:** none
- **Notes:** both occurrences of `FIRST` render the italic+® pair (same mark
  variant). Use the paragraph style, not a heading.

## Public shape

Props (name — type — description):

- `FIRST` — no props — inline italic wordmark + `®`
- `FirstCopyright.class` — `string` (optional) — classes forwarded to the `<p>`
  (typical: `text-xs text-foreground-subtle`)
