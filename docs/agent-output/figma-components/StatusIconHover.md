# StatusIconHover

- **Source:** packages/ui/src/StatusIcon/StatusIconHover.tsx
- **Story:** none
- **Public export:** `StatusIconHover`
- **Variant axis (if any):** `hover` state — `bare` (no timestamps → no popover)
  vs. `popover-open` (started and/or finished timestamps present)

## Variants

### bare

- **Figma frame label:** bare
- **Approximate pixel size:** 16 × 16 (identical to a plain StatusIcon)
- **Copy / text:** none
- **Colors (palette role names, NOT hex):** inherits from the nested
  `StatusIcon` (see StatusIcon.md for per-status fills)
- **Icons / vectors:** instance of the `StatusIcon` component (see
  StatusIcon.md). Wrapped in an `inline-flex shrink-0` span so it occupies the
  icon's intrinsic box only when hover content exists; in bare mode the wrapper
  is skipped entirely.
- **Notes:** nest the `StatusIcon` Figma component here — do not re-draw the
  glyph. In source this is just the fallback branch of a `<Show>`.

### popover-open

- **Figma frame label:** popover-open
- **Approximate pixel size:** popover panel ~260 × ~92 (max-w-xs ≈ 20rem);
  positioned above the trigger icon with an 8px offset
- **Copy / text:** (finished state — both timestamps present)
  - bold headline: "You have completed this lesson."
  - line 1: `Started: <formatted date>` (e.g. `Started: Mar 4, 2026`)
  - line 2: `Finished: <formatted date>` (e.g. `Finished: Mar 6, 2026`)
  - alternate copy (started-only, no finish):
    - headline: "You have started this lesson."
    - line: `Started: <formatted date>`
    - optional trailing line (when `codeFinishCondition` is true, `mt-2`): "Run
      your code and read till the end to complete this lesson."
- **Colors (palette role names, NOT hex):**
  - popover background: `app.background`
  - popover border: `app.border`
  - headline text: `app.foreground` (bold)
  - body text: `app.foregroundMuted`
  - trigger icon fill: inherits per-status (see StatusIcon.md)
  - drop shadow: literal — preserve as `shadow-lg` (theme-independent depth cue;
    use a literal rgba box-shadow, not a palette role)
- **Icons / vectors:** StatusIcon instance (trigger), see StatusIcon.md. Popover
  panel is a rounded rectangle, no arrow.
- **Notes:** panel is portaled to `document.body` via Tippy; in Figma just show
  it floating above the trigger. Panel class from HoverCard is
  `rounded border border-app-border bg-background px-3 py-2 text-left text-xs leading-snug text-primary shadow-lg max-w-xs`.
  Dates use the user's locale via `toLocaleDateString` with
  `{ year: "numeric", month: "short", day: "numeric" }` — show e.g.
  `Mar 6, 2026`. Headline is `font-semibold`; body is default weight. Lines use
  `block` layout (stacked), spacing comes from `mb-1` on headline and `mt-2` on
  the optional code-finish hint.

## Public shape

Props (name — type — description):

- `status` — `"todo" | "in-progress" | "done" | "placement-passed"` — forwarded
  to the nested `StatusIcon`
- `startedAt` — `number` (optional, epoch ms) — if present, drives
  started-line + makes the popover active
- `finishedAt` — `number` (optional, epoch ms) — if present, switches headline
  to "completed" and shows finished-line
- `codeFinishCondition` — `boolean` (optional) — when true and not yet finished,
  appends the "Run your code…" hint
