# LessonLink

- **Source:** packages/ui/src/LessonLink/LessonLink.tsx
- **Story:** none
- **Public export:** `LessonLink` (type `LessonLinkProps`)
- **Variant axis (if any):** `state` with values `default` | `hover` | `focus`.
  All three share the same text content; only border/background change.

## Variants

### default

- **Figma frame label:** `state=default`
- **Approximate pixel size:** 360 × 28 (grows with text)
- **Copy / text (plausible breadcrumb, Unit › Chapter › Lesson):**
  - unit title: "Intro to Java"
  - separator: `›`
  - chapter title: "Draw a Field"
  - separator: `›`
  - lesson title: "Using Grid Characters"
- **Colors:**
  - border: `app.border`
  - background: transparent (inherits `app.background`)
  - unit title text: `app.foregroundMuted`
  - chapter title text: `app.foregroundMuted`
  - separators (`›`): `app.foregroundSubtle`
  - lesson title text: `accent.primary` (weight 500)
- **Icons / vectors:** none; the `›` separators are the Unicode character U+203A
  (single right-pointing angle quotation mark) rendered as text, not SVG.
- **Notes:** `inline-flex`, `items-center`, 6px gap between runs, 8px horizontal
  / 2px vertical padding, 6px radius, 14px text (`text-sm`), `align-baseline`,
  `no-underline`. Only the last segment (lesson title) uses the accent color and
  `font-medium`.

### hover

- **Figma frame label:** `state=hover`
- **Approximate pixel size:** same as default
- **Copy / text:** same as default
- **Colors:**
  - border: `accent.primary`
  - background: `app.backgroundOffset`
  - unit / chapter text: `app.foregroundMuted`
  - separators: `app.foregroundSubtle`
  - lesson title text: `accent.primary`
- **Icons / vectors:** none
- **Notes:** `transition-colors`. Only the border + background change.

### focus

- **Figma frame label:** `state=focus`
- **Approximate pixel size:** same as default
- **Copy / text:** same as default
- **Colors:**
  - border: `accent.primary`
  - background: transparent
  - text roles: same as default
- **Icons / vectors:** none
- **Notes:** `focus:outline-none` — the colored border is the focus ring (no
  additional `ring-*` applied).

## Public shape

Props (name — type — description):

- `href` — `string` — URL for the anchor.
- `unitTitle` — `string` — first breadcrumb segment (muted).
- `chapterTitle` — `string` — middle breadcrumb segment (muted).
- `lessonTitle` — `string` — final segment, rendered in the accent color and
  `font-medium`.
