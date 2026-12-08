# Phase 4 — CourseRow split & landing cutover

Collapse the landing page's `CourseRow` from an in-place expander down
to a card that links to the new course page. This is the cutover —
after this, the landing page no longer shows chapters inline.

## Current shape (what to take apart)

`web/src/components/CourseRow/CourseRow.tsx` currently exports one
component and privately holds four more:

| Symbol           | Role                                                            | After this phase                                                                                                                     |
| ---------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `CourseRow`      | Section with button that toggles collapse, chapters grid below. | Replaced by `CourseCard` — summary only, links to `/units/<slug>`.                                                                   |
| `OfflineBadge`   | "offline" / "N/M" pill.                                         | Keep as-is, move into `CourseCard`.                                                                                                  |
| `CourseProgress` | Multi-segment progress bar + hover card.                        | **Extract to its own file** — `web/src/components/CourseProgress/`. Both `CourseCard` (landing) and `CourseDetail` (phase 3) use it. |
| `ChapterBox`     | Card with chapter header + lesson list.                         | Moves to `CourseDetail` (phase 3 already references it). Remove from here.                                                           |
| `LessonRow`      | Single-row lesson link.                                         | **Extract** — `web/src/components/LessonRow/`. Course page uses it.                                                                  |

Phase 3 writes `CourseDetail.tsx` assuming the extractions in this
phase have landed. If phase 3 is done first (likely, since it's where
the visual work lives), keep temporary copies in the course detail
file and delete them when this phase lands.

## `CourseCard` shape

Per the ref (4 course cards on `ui-refs/index.html` landing):

```tsx
<a
  href={localizeHref(`/units/${props.course.slug}`)}
  class="group flex flex-col gap-4 rounded-lg border border-background-offset p-6 transition-colors hover:bg-background-offset"
>
  <div class="flex items-baseline gap-3">
    <span class="font-mono text-xs uppercase tracking-wider text-foreground-subtle">
      Course {formatOrder(props.course.order)}
    </span>
    <OfflineBadge {...offline()} />
  </div>
  <h2 class="text-2xl font-semibold tracking-tight">{props.course.title}</h2>
  <p class="text-foreground-muted">{props.course.blurb}</p>
  <div class="mt-auto flex items-center gap-4 text-sm text-foreground-subtle">
    <span>{props.course.totals.lessonCount} lessons</span>
    <span>{formatDuration(props.course.totals.estMinutes)}</span>
    <CourseProgress {...progress()} />
  </div>
</a>
```

Headless-ish: it reads context exactly where the current `CourseRow`
does (`createUnitDownloadedStatus` for offline state). Keep it in
`web/`, not `packages/ui` — same ownership rule as before.

## Files to delete

- `web/src/components/CourseRow/collapsed-context.tsx` — the collapse
  state served only the expand-in-place UX. Grep for
  `useCollapsedCourses` / `CollapsedCoursesProvider` before deleting;
  anything in `__root.tsx` or `index.tsx` that wraps a provider comes
  out.
- `web/src/components/CourseRow/CourseRow.stories.tsx` is replaced by
  `CourseCard.stories.tsx`. The current stories exercise the expanded
  state, which no longer exists. Port the "progress" variants to
  stories on `CourseProgress` instead.

## Landing page edits

`web/src/routes/index.tsx` currently does:

```tsx
<For each={index().units}>{(unit) => <CourseRow course={unit} />}</For>
```

After this phase:

```tsx
<div class="grid gap-6 md:grid-cols-2">
  <For each={index().units}>{(unit) => <CourseCard course={unit} />}</For>
</div>
```

Two-column grid matches the ref (4 cards in a 2×2). Drop the
`CollapsedCoursesProvider` wrapper if present.

## Lesson row context menu

`createLessonRowContextMenu` was invoked per-row in the old
`CourseRow`. It still belongs on `LessonRow` after extraction —
course page needs right-click-to-open-in-new-tab too. No change in
behaviour, just moves with the component.

## Responsive note (worth deciding up front)

The ref is 1280px. Two-column cards work fine at desktop; on narrow
viewports they stack. The current `CourseRow` had its own responsive
logic (`md:flex-row` on the header). `CourseCard` doesn't need that —
cards are naturally stackable. Don't over-engineer; let the grid do
the work.

## Verification

- Landing page renders a card per unit. Clicking a card lands on
  `/units/<slug>` (the phase 3 page).
- Progress bar on the card updates when lesson statuses change
  (`UserDataProvider`-driven). The hover card still works.
- Offline badge still reflects `createUnitDownloadedStatus`.
- No dangling imports of `CollapsedCoursesContext` /
  `useCollapsedCourses` anywhere — grep clean.
- `pnpm --filter week0-web test:e2e` — the existing
  `client-side nav keeps locale prefix` test navigates from landing;
  make sure it still passes. Any test that specifically clicked an
  expand chevron needs rewriting.
- `pnpm typecheck` passes at root.
- Visual sweep of landing against `ui-refs/index.html`. Card ordering,
  hierarchy, muted text colors.
