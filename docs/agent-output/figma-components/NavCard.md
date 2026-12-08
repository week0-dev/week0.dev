# NavCard

- **Source:** packages/ui/src/NavCard/NavCard.tsx
- **Story:** packages/ui/src/NavCard/NavCard.stories.tsx
- **Public export:** `NavCard`, type `NavCardProps`, type `NavCardDirection`
- **Variant axis (if any):** two axes — `direction` with values `prev` | `next`
  (arrow placement + alignment), and `importance` with values `essential` |
  `useful` | `niche` (via the nested `ImportanceBadge`). The stories collapse
  these into labeled scenarios: previous / next / skip-to-unread / niche-target
  / long-title-wraps.

## Variants

### previous

- **Figma frame label:** previous
- **Approximate pixel size:** 320 × 64 (single-line title)
- **Copy / text:**
  - label (small, uppercase, monospace): "Previous"
  - title: "Why Java"
- **Colors (palette role names, NOT hex):**
  - card background: `app.background` (hover → `app.backgroundOffset`)
  - border: `app.border`
  - label text: `app.foregroundMuted`
  - title text: `app.foreground`
  - arrow (default): `app.foregroundMuted`
  - arrow (hover): `app.foreground`
  - importance badge: handled by nested `ImportanceBadge` (see Notes)
- **Icons / vectors:** left arrow (`AiOutlineArrowLeft`).
  `viewBox="0 0 1024 1024"`, `fill="currentColor"`. Path:
  - `d="M872 474H286.9l350.2-304c5.6-4.9 2.2-14-5.2-14h-88.5c-3.9 0-7.6 1.4-10.5 3.9L155 487.8a31.96 31.96 0 0 0 0 48.3L535.1 866c1.5 1.3 3.3 2 5.2 2h91.5c7.4 0 10.8-9.2 5.2-14L286.9 550H872c4.4 0 8-3.6 8-8v-60c0-4.4-3.6-8-8-8z"`
- **Notes:** arrow on the left, text left-aligned. Top row inside the text
  block: label on the LEFT, `ImportanceBadge` on the RIGHT (importance =
  essential). `rounded` border (4px), `px-4 py-3`, `gap-3`. Label is
  `font-mono text-[10px] uppercase tracking-widest`. Title is
  `text-sm font-medium`. Rendered as an `<a>`; `rel="prev"` on primary
  sequential link.

### next

- **Figma frame label:** next
- **Approximate pixel size:** 320 × 64
- **Copy / text:**
  - label: "Next"
  - title: "History of Java and why it exists"
- **Colors (palette role names, NOT hex):** same as `previous`.
- **Icons / vectors:** right arrow (`AiOutlineArrowRight`).
  `viewBox="0 0 1024 1024"`, `fill="currentColor"`. Path:
  - `d="M869 487.8 491.2 159.9c-2.9-2.5-6.6-3.9-10.5-3.9h-88.5c-7.4 0-10.8 9.2-5.2 14l350.2 304H152c-4.4 0-8 3.6-8 8v60c0 4.4 3.6 8 8 8h585.1L386.9 854c-5.6 4.9-2.2 14 5.2 14h91.5c1.9 0 3.8-.7 5.2-2L869 536.2a32.07 32.07 0 0 0 0-48.4z"`
- **Notes:** arrow on the RIGHT, outer flex uses `justify-end`, text block uses
  `text-right`. Top row inside the text block mirrors `previous`:
  `ImportanceBadge` on the LEFT, label on the RIGHT. Importance = essential.
  `rel="next"`.

### skip-to-unread

- **Figma frame label:** skip-to-unread
- **Approximate pixel size:** 320 × 64
- **Copy / text:**
  - label: "Skip to unread"
  - title: "Variables and types"
- **Colors (palette role names, NOT hex):** same as `next`.
- **Icons / vectors:** right arrow (same path as `next`).
- **Notes:** structurally identical to `next` but `rel` is omitted (secondary
  skip link). Importance = useful (ImportanceBadge variant changes).

### niche-target

- **Figma frame label:** niche-target
- **Approximate pixel size:** 320 × 80 (title may wrap on one line but is long)
- **Copy / text:**
  - label: "Next"
  - title: "A deep dive on rarely-used operator overloads"
- **Colors (palette role names, NOT hex):** same as `next`.
- **Icons / vectors:** right arrow (same path as `next`).
- **Notes:** demonstrates the `niche` `ImportanceBadge` variant.

### long-title-wraps

- **Figma frame label:** long-title-wraps
- **Approximate pixel size:** 320 × 128 (title wraps across ~4 lines)
- **Copy / text:**
  - label: "Next"
  - title: "Understanding the lifecycle of a FRC command: scheduling, execution,
    interruption, and the interplay between requirements and default commands"
- **Colors (palette role names, NOT hex):** same as `next`.
- **Icons / vectors:** right arrow (same path as `next`).
- **Notes:** title uses `break-words`; the card itself has `min-w-0` + inner
  `flex-1` so the text block can shrink and wrap. Importance = essential. Height
  grows with wrap — set auto-layout to hug vertically in Figma.

## Public shape

Props (name — type — description):

- `href` — `string` — target URL
- `label` — `string` — small uppercase label (e.g. "Previous", "Next", "Skip to
  unread")
- `title` — `string` — primary lesson title
- `importance` — `"essential" | "useful" | "niche"` — forwarded to
  `ImportanceBadge`
- `direction` — `"prev" | "next"` — controls arrow side + text alignment +
  importance-vs-label order
- `rel` — `string` (optional) — `rel` attribute on the `<a>` (`"prev"` /
  `"next"` for sequential pair; omit for skip links)

**Nested components to instance in Figma:** `ImportanceBadge` (see repo; not
covered here) — it's a pill with uppercase text whose border/text color varies
with importance. The NavCard swaps its position (left vs. right of the label)
based on `direction`.
