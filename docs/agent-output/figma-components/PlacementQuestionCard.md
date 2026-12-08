# PlacementQuestionCard

- **Source:** packages/ui/src/PlacementQuestionCard/PlacementQuestionCard.tsx
- **Story:** none
- **Public export:** `PlacementQuestionCard`, type `PlacementQuestionCardProps`,
  type `PlacementCoveredLesson`
- **Variant axis (if any):** none — a single full-screen layout. Dynamic content
  comes in via `children` (the question renderer), `actions` (footer buttons),
  and `feedback` (optional inline response).

## Variants

### default

- **Figma frame label:** default
- **Approximate pixel size:** full viewport (min-h-screen); content column
  centered at `max-w-3xl` (≈768px). A reasonable mock frame is 1280 × 900.
- **Copy / text:**
  - header left (small, uppercase, monospace): `Question 2 of 5` (where 2 =
    `index`, 5 = `total`)
  - covered-lessons heading (small, uppercase, monospace): "Covers these
    lessons"
  - empty-state fallback (when no covered lessons): "This question doesn't cover
    any specific lessons."
  - body: supplied by `children` slot — a multiple-choice pane, drag-reorder
    puzzle, etc. Use lorem ipsum placeholder in Figma.
  - feedback (optional slot): inline response between question and actions.
  - footer: supplied by `actions` slot — typically Skip / Submit / Next buttons,
    right-aligned.
- **Colors (palette role names, NOT hex):**
  - page background: `app.background`
  - header + footer border: `app.border`
  - footer background: `app.backgroundOffset`
  - header label text, covered-lessons heading: `app.foregroundSubtle`
  - question card background: `app.backgroundOffset`
  - question card border: `app.border`
  - covered-lessons section: transparent background, dashed border `app.border`
  - empty-state fallback text: `app.foregroundMuted`
  - progress-dots (completed/current): `accent.primary`
  - progress-dots (remaining): `app.backgroundOffset`
  - shadow on question card: `shadow-sm` — literal theme-independent box-shadow
    (preserve as literal, not a palette role)
- **Icons / vectors:** none. Progress dots are rectangles
  `h-1.5 w-6 rounded-full` (6px tall × 24px wide).
- **Notes:**
  - Three-row vertical layout: header (border-bottom) → scrollable main → footer
    (border-top).
  - Each row has an inner `max-w-3xl` container centered with `mx-auto`.
  - Header lays out as flex `justify-between`, label on the left, progress-dots
    on the right. Progress-dots are rendered as an `<ol>` with
    `aria-hidden="true"` and `gap-1.5`; dots up through `index` get the accent
    fill, the rest get the offset background.
  - Question card: `rounded-lg border p-6 shadow-sm`. Feedback slot renders with
    `mt-4` below the children when present.
  - Covered-lessons section: `rounded-lg border border-dashed p-5`. When
    `coveredLessons.length > 0`, renders as a horizontal wrap of `LessonLink`
    pills in a `<ul>` with `flex flex-wrap gap-2` (**nest `LessonLink` component
    instances here** — do not re-draw the pills).
  - Main area has `overflow-y-auto` so long question bodies scroll; outer card
    stays pinned.
  - Footer row uses `justify-end gap-3`.

## Public shape

Props (name — type — description):

- `index` — `number` — 1-based current question number (shown as "Question
  {index} of {total}" and fills progress-dots)
- `total` — `number` — total questions in the placement
- `coveredLessons` — `readonly PlacementCoveredLesson[]` — lessons that get
  marked `placement-passed` if answered correctly; each has
  `{ href, unitTitle, chapterTitle, lessonTitle }` and feeds a `LessonLink`
- `children` — `JSX.Element` — the question renderer slot (multiple-choice,
  drag-reorder, etc.)
- `actions` — `JSX.Element` — footer action buttons slot (Skip / Submit / Next)
- `feedback` — `JSX.Element` (optional) — inline feedback shown between the
  question and the actions
