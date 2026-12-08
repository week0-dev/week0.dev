# StatusIcon

- **Source:** packages/ui/src/StatusIcon/StatusIcon.tsx
- **Story:** packages/ui/src/StatusIcon/StatusIcon.stories.tsx
- **Public export:** `StatusIcon`, `statusLabel`, `defaultStatusLabels`, type
  `LessonStatus`, type `StatusLabels`
- **Variant axis (if any):** `status` with values `todo` | `in-progress` |
  `done` | `placement-passed`; plus a size override via `class` (story
  demonstrates `text-3xl` as "Large")

## Variants

### todo

- **Figma frame label:** todo
- **Approximate pixel size:** 16 × 16 (text-base glyph; `shrink-0`)
- **Copy / text:** none (accompanying `statusLabel` is "Not started" when
  rendered next to the icon)
- **Colors (palette role names, NOT hex):**
  - fill: `app.foregroundSubtle`
- **Icons / vectors:** outline check-in-circle. `viewBox="0 0 1024 1024"`,
  `fill="currentColor"`. Two `<path>` elements:
  - `d="M699 353h-46.9c-10.2 0-19.9 4.9-25.9 13.3L469 584.3l-71.2-98.8c-6-8.3-15.6-13.3-25.9-13.3H325c-6.5 0-10.3 7.4-6.5 12.7l124.6 172.8a31.8 31.8 0 0 0 51.7 0l210.6-292c3.9-5.3.1-12.7-6.4-12.7z"`
  - `d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64zm0 820c-205.4 0-372-166.6-372-372s166.6-372 372-372 372 166.6 372 372-166.6 372-372 372z"`
- **Notes:** source: `AiOutlineCheckCircle` from `solid-icons/ai`. Open/outline
  ring (unfilled state).

### in-progress

- **Figma frame label:** in-progress
- **Approximate pixel size:** 16 × 16
- **Copy / text:** none (label "In progress")
- **Colors (palette role names, NOT hex):**
  - fill: `diagnostic.warningForeground`
- **Icons / vectors:** filled check-in-circle. `viewBox="0 0 1024 1024"`,
  `fill="currentColor"`. Single path:
  - `d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64zm193.5 301.7-210.6 292a31.8 31.8 0 0 1-51.7 0L318.5 484.9c-3.8-5.3 0-12.7 6.5-12.7h46.9c10.2 0 19.9 4.9 25.9 13.3l71.2 98.8 157.2-218c6-8.3 15.6-13.3 25.9-13.3H699c6.5 0 10.3 7.4 6.5 12.7z"`
- **Notes:** source: `AiFillCheckCircle` tinted amber. Same shape as `done` and
  `placement-passed`.

### done

- **Figma frame label:** done
- **Approximate pixel size:** 16 × 16
- **Copy / text:** none (label "Completed")
- **Colors (palette role names, NOT hex):**
  - fill: `diagnostic.successForeground`
- **Icons / vectors:** filled check-in-circle (same path as `in-progress`
  above).
- **Notes:** source: `AiFillCheckCircle` tinted green.

### placement-passed

- **Figma frame label:** placement-passed
- **Approximate pixel size:** 16 × 16
- **Copy / text:** none (label "Passed placement")
- **Colors (palette role names, NOT hex):**
  - fill: `accent.primary`
- **Icons / vectors:** filled check-in-circle (same path as `in-progress`).
- **Notes:** source: `AiFillCheckCircle` tinted brand-blue. Visually
  distinguishes a placement-test credit from a lesson completion.

### large

- **Figma frame label:** large
- **Approximate pixel size:** 32 × 32 (`text-3xl` → ~1.875rem/30px)
- **Copy / text:** none
- **Colors (palette role names, NOT hex):** `diagnostic.successForeground`
  (story uses `status: "done"`)
- **Icons / vectors:** same filled check-in-circle as `done`.
- **Notes:** this is a size variant — in Figma treat it as a copy of `done`
  scaled up. Consumer passes `class="text-3xl"`.

## Public shape

Props (name — type — description):

- `status` — `"todo" | "in-progress" | "done" | "placement-passed"` — which
  glyph/color combo to render
- `class` — `string` (optional) — extra classes appended to the icon (used for
  size overrides like `text-3xl`)
