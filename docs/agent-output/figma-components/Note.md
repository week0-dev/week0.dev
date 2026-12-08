# Note

- **Source:** packages/ui/src/Note/Note.tsx
- **Story:** packages/ui/src/Note/Note.stories.tsx
- **Public export:** `Note` (types `NoteProps`, `NoteVariant`)
- **Variant axis (if any):** `variant` with values `normal` | `info` |
  `important` | `warning`; secondary axis `header` with `shown` | `hidden`.

Container (all variants): `<aside role="note">`, 6px radius, 4px left border,
horizontal padding 16px, vertical padding 12px, 14px text,
`line-height: relaxed` on body. Header row: `margin-bottom: 6px`, 12px
font-size, weight 600, uppercase, `letter-spacing: wide`, 6px gap between icon
and label, icon is 16 × 16.

## Variants

### normal

- **Figma frame label:** `variant=normal`
- **Approximate pixel size:** 560 × 56
- **Copy / text:**
  - header: hidden (default title is `""` for normal)
  - body: "Plain note with no header or color accent — use for asides that don't
    need attention."
- **Colors:**
  - background: `app.backgroundOffset`
  - left border: `app.border`
  - body text: `app.foreground`
- **Icons / vectors:** none
- **Notes:** single column, no header row rendered.

### info

- **Figma frame label:** `variant=info`
- **Approximate pixel size:** 560 × 84
- **Copy / text:**
  - header: "Info"
  - body: "Fenced code blocks default to the language of the current lesson.
    Override with `java / `markdown as needed."
- **Colors:**
  - background: `app.backgroundOffset`
  - left border: `diagnostic.infoForeground`
  - header text + icon: `diagnostic.infoForeground`
  - body text: `app.foreground`
- **Icons / vectors:** `AiOutlineInfoCircle` (solid-icons/ai), viewBox
  `0 0 1024 1024`, `fill="currentColor"`.
  - Path 1 (ring):
    `d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64zm0 820c-205.4 0-372-166.6-372-372s166.6-372 372-372 372 166.6 372 372-166.6 372-372 372z"`
  - Path 2 (dot + stem):
    `d="M464 336a48 48 0 1 0 96 0 48 48 0 1 0-96 0zm72 112h-48c-4.4 0-8 3.6-8 8v272c0 4.4 3.6 8 8 8h48c4.4 0 8-3.6 8-8V456c0-4.4-3.6-8-8-8z"`
- **Notes:** header label is uppercase.

### important

- **Figma frame label:** `variant=important`
- **Approximate pixel size:** 560 × 84
- **Copy / text:**
  - header: "Important"
  - body: "Autosave only fires once you start editing. New projects get their
    first row created on the first keystroke."
- **Colors:**
  - background: `interactive.activeBackground`
  - left border: `app.foreground` (source uses `border-l-primary`, which maps to
    the palette `--color-primary` = `app.foreground`)
  - header text + icon: `app.foreground` (same `text-primary` mapping)
  - body text: `app.foreground`
- **Icons / vectors:** `AiFillStar`, viewBox `0 0 1024 1024`,
  `fill="currentColor"`.
  - `d="m908.1 353.1-253.9-36.9L540.7 86.1c-3.1-6.3-8.2-11.4-14.5-14.5-15.8-7.8-35-1.3-42.9 14.5L369.8 316.2l-253.9 36.9c-7 1-13.4 4.3-18.3 9.3a32.05 32.05 0 0 0 .6 45.3l183.7 179.1-43.4 252.9a31.95 31.95 0 0 0 46.4 33.7L512 754l227.1 119.4c6.2 3.3 13.4 4.4 20.3 3.2 17.4-3 29.1-19.5 26.1-36.9l-43.4-252.9 183.7-179.1c5-4.9 8.3-11.3 9.3-18.3 2.7-17.5-9.5-33.7-27-36.3z"`
- **Notes:** this is the only variant with a tinted background (not
  `app.backgroundOffset`). The `text-primary` role is the default foreground;
  we're reusing it as the accent intentionally.

### warning

- **Figma frame label:** `variant=warning`
- **Approximate pixel size:** 560 × 84
- **Copy / text:**
  - header: "Warning"
  - body: "Deleting a project is permanent. There is no undo and no soft-delete;
    the row is removed from D1."
- **Colors:**
  - background: `app.backgroundOffset`
  - left border: `diagnostic.errorForeground`
  - header text + icon: `diagnostic.errorForeground`
  - body text: `app.foreground`
- **Icons / vectors:** `AiFillWarning`, viewBox `0 0 1024 1024`,
  `fill="currentColor"`.
  - `d="m955.7 856-416-720c-6.2-10.7-16.9-16-27.7-16s-21.6 5.3-27.7 16l-416 720C56 877.4 71.4 904 96 904h832c24.6 0 40-26.6 27.7-48zM480 416c0-4.4 3.6-8 8-8h48c4.4 0 8 3.6 8 8v184c0 4.4-3.6 8-8 8h-48c-4.4 0-8-3.6-8-8V416zm32 352a48.01 48.01 0 0 1 0-96 48.01 48.01 0 0 1 0 96z"`
- **Notes:** source uses `border-l-diagnostic-error` / `text-diagnostic-error` —
  maps to the error role.

### custom-title

- **Figma frame label:** `variant=info, header=custom`
- **Approximate pixel size:** 560 × 84
- **Copy / text:**
  - header: "FRC-specific" (overrides default "Info")
  - body: "On WPILib, the main class is `Robot` and the entry point is
    `robotInit()`."
- **Colors / icon:** same as `info` variant.
- **Notes:** same layout as info; demonstrates the `title` override prop.

### header-hidden

- **Figma frame label:** `variant=warning, header=hidden`
- **Approximate pixel size:** 560 × 56
- **Copy / text:**
  - header: none (title = `""` hides header + icon)
  - body:
    `Passing title="" hides the header and icon while keeping the color accent.`
- **Colors:** container same as `warning`; body text `app.foreground`; left
  border `diagnostic.errorForeground`.
- **Icons / vectors:** none (icon suppressed with header).
- **Notes:** demonstrates `title=""` sentinel. Body alone, left border still
  colored.

## Public shape

Props (name — type — description):

- `variant` — `"normal" | "info" | "important" | "warning" | undefined` — picks
  accent + icon + default title (default `"normal"`).
- `title` — `string | undefined` — overrides default title; empty string hides
  the header entirely.
- `children` — `JSX.Element` — body content.
- `class` — `string | undefined` — extra classes appended to root.
