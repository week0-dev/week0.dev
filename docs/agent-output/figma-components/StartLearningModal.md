# StartLearningModal

- **Source:** packages/ui/src/StartLearningModal/StartLearningModal.tsx
- **Story:** packages/ui/src/StartLearningModal/StartLearningModal.stories.tsx
- **Public export:** `StartLearningModal`, type `StartLearningModalProps`, type
  `StartLearningColumn`, type `StartLearningOption`
- **Variant axis (if any):** none in the component itself — the three stories
  just vary the `columns` data to demonstrate common states.

## Variants

### all-columns-populated

- **Figma frame label:** all-columns-populated
- **Approximate pixel size:** 840–1100 × 420 (story wrapper:
  `min-w-[840px] max-w-[1100px] min-h-[420px]`)
- **Copy / text:**
  - title (h2): "Where would you like to start?"
  - column 1 heading: "Review"
    - option 1 — prefix "Start from the beginning" + LessonLink
      `Intro to week0 › Orientation › Editor tour`
  - column 2 heading: "Fill in gaps"
    - option 1 — prefix "Start from the first incomplete lesson" + LessonLink
      `Intro to Java › Control flow › For loops`
    - option 2 — prefix "Start from the first incomplete essential lesson" +
      LessonLink `Intro to Java › Data › Strings`
  - column 3 heading: "Continue"
    - option 1 — prefix "Continue your most recent lesson" + LessonLink
      `Intro to Java › Projects › Basics mini project`
    - option 2 — prefix "Start the next lesson after your most recent" +
      LessonLink `Intro to Java › Data › Primitives`
- **Colors (palette role names, NOT hex):**
  - modal shell background (story wrapper): `app.background`
  - modal shell border (story wrapper): `app.backgroundOffset`
  - heading (title): `app.foreground`
  - column headings: `app.foregroundSubtle`
  - option card border (default): `app.backgroundOffset`
  - option card border (hover): `accent.primary`
  - option card background (hover): `app.backgroundOffset`
  - option card focus ring: `interactive.focusBorder`
  - option prefix text (inside label): `app.foregroundMuted`
  - LessonLink border/colors: handled by nested `LessonLink` component
- **Icons / vectors:** none
- **Notes:**
  - Root is a column flex `h-full p-8 gap-6`.
  - Title: `text-lg font-semibold tracking-tight`.
  - Below the title is the three-column grid:
    `grid grid-cols-1 sm:grid-cols-3 gap-5 flex-1 min-h-0`. Mobile collapses to
    a single column; Figma mock the desktop (3-col) frame.
  - Each column: `flex flex-col gap-3 min-h-0`. Column heading is
    `text-xs font-medium uppercase tracking-wide`.
  - Each option is an `<a>` styled as a card:
    `flex flex-1 flex-col justify-between gap-3 rounded-md border px-4 py-3 text-sm`.
    Cards share `flex-1` so they stretch to fill column height — if a column has
    two options, they split; one option fills.
  - The option label in the story is a vertical `flex flex-col gap-2` of the
    prefix line (text-sm muted) above a `LessonLink` instance. **Nest the
    `LessonLink` component in Figma** — don't re-draw the breadcrumb.

### essential-deduped

- **Figma frame label:** essential-deduped
- **Approximate pixel size:** 840–1100 × 420
- **Copy / text:**
  - title: "Where would you like to start?"
  - column 1 "Review": one option — "Start from the beginning" +
    `Intro to week0 › Orientation › Editor tour`
  - column 2 "Fill in gaps": one option — "Start from the first incomplete
    lesson" + `Intro to Java › Data › Variables`
  - column 3 "Continue": one option — "Continue your most recent lesson" +
    `Intro to Java › Data › Variables`
- **Colors (palette role names, NOT hex):** same as all-columns-populated.
- **Icons / vectors:** none
- **Notes:** structurally the same as all-columns-populated, just one option per
  column. The second "essential" row in column 2 is dropped by the caller when
  the first-incomplete already is essential — the modal itself has no dedup
  logic.

### everything-complete

- **Figma frame label:** everything-complete
- **Approximate pixel size:** 840–1100 × 420
- **Copy / text:**
  - title: "Where would you like to start?"
  - column 1 "Review": one option — "Start from the beginning" +
    `Intro to week0 › Orientation › Editor tour`
  - column 2 "Fill in gaps": empty — single centered em-dash placeholder "—"
  - column 3 "Continue": empty — single centered em-dash placeholder "—"
- **Colors (palette role names, NOT hex):**
  - em-dash placeholder: `app.foregroundSubtle` (`text-xs italic`)
  - all other roles same as above
- **Icons / vectors:** none
- **Notes:** the `<Show fallback>` branch renders a single
  `<p class="text-xs italic text-foreground-subtle">—</p>` when
  `options.length === 0`. Treat the em-dash as a single-glyph placeholder; it
  does NOT get the card border.

## Public shape

Props (name — type — description):

- `title` — `string` — modal heading text
- `columns` — `readonly StartLearningColumn[]` — ordered columns; each
  `{ heading: string, options: readonly StartLearningOption[] }`
- `onSelect` — `(option: StartLearningOption) => void` (optional) — fired before
  navigation (e.g. to close the hosting modal)

`StartLearningOption` is `{ label: JSX.Element, href: string }` — the `label` is
a JSX slot so callers can nest arbitrary structure (the stories use prefix +
`LessonLink`).

**Nested components to instance in Figma:** `LessonLink` (breadcrumb-pill link;
separate component). Each option's label is built from a prefix line + a
`LessonLink` instance.
