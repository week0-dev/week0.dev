# ImportanceBadge

- **Source:** packages/ui/src/ImportanceBadge/ImportanceBadge.tsx
- **Story:** none
- **Public export:** `ImportanceBadge`
- **Variant axis (if any):** `importance` with values `essential` | `useful` |
  `niche`

## Variants

### essential

- **Figma frame label:** essential
- **Approximate pixel size:** 72 × 18 (10px uppercase text, 8px horizontal + 2px
  vertical padding, pill)
- **Copy / text:**
  - label: `ESSENTIAL` (source string "Essential" rendered uppercase via CSS)
- **Colors (palette role names, NOT hex):**
  - border: `app.foregroundMuted`
  - text: `app.foreground`
  - background: transparent
- **Icons / vectors:** none
- **Notes:** `rounded-full` pill, 1px border, `px-2 py-0.5`, `text-[10px]`,
  `uppercase`, `tracking-wider`. Non-shrinking (`shrink-0`).

### useful

- **Figma frame label:** useful
- **Approximate pixel size:** 58 × 18
- **Copy / text:**
  - label: `USEFUL`
- **Colors (palette role names, NOT hex):**
  - border: `app.foregroundSubtle`
  - text: `app.foregroundMuted`
  - background: transparent
- **Icons / vectors:** none
- **Notes:** same pill geometry; lower-contrast pair for secondary importance.

### niche

- **Figma frame label:** niche
- **Approximate pixel size:** 54 × 18
- **Copy / text:**
  - label: `NICHE`
- **Colors (palette role names, NOT hex):**
  - border: `app.foregroundSubtle`
  - text: `app.foregroundSubtle`
  - background: transparent
- **Icons / vectors:** none
- **Notes:** lowest-contrast pair; both border and text use the subtle role.

## Public shape

Props (name — type — description):

- `importance` — `"essential" | "useful" | "niche"` (required) — picks the
  color + label pair
- `class` — `string` (optional) — extra classes (sizing, margin) forwarded to
  the `<span>`
