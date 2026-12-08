# Phase 5 — Cross-references & cleanup

After phase 4 lands, the new course route is linked from the landing
page. This phase closes the loop: everything else in the app that
"knew" a unit only existed on the landing page needs to be updated to
treat `/units/<slug>` as the canonical unit home.

## Checklist

Each item is a short grep + edit. None of them individually is big;
collectively they are the "is the migration actually done" signal.

### 1. `BreadcrumbNav`

`web/src/components/TopBar/BreadcrumbNav.tsx` — currently the active
unit's crumb either has no href or points at
`/#chapter-<id>`-style anchors on the landing page. Point the unit
crumb at `localizeHref("/units/<slug>")`. The chapter crumb stays
non-linkable (no chapter page). Lesson stays current.

Verify against `BreadcrumbNav.stories.tsx` — update the
"all done" and progress stories to expect the new unit href.

### 2. `StartLearningModal`

`packages/ui` — exports `StartLearningModal`, used from
`web/src/routes/index.tsx` "Start Learning" CTA. It currently links
into the first lesson of each column. Keep that direct-to-lesson
behaviour — zero friction for the primary CTA. The course page is
discoverable via the landing card next to it; no need to funnel
through it from the modal.

### 3. `LessonNav` previous/next

`packages/editor/src/Shared/LessonNav/LessonNav.tsx` — renders
prev/next lesson cards. Current back-at-boundary behaviour is
"previous" crosses chapter/unit boundaries. Decide whether the course
page gets an explicit "back to course" link in the lesson footer.
Recommendation: add a third card ("Course home") that appears only
on the first lesson of a unit, pointing at `/units/<slug>`. Keeps the
simple two-card UI everywhere else untouched.

### 4. Offline / downloaded-unit UI

`createUnitDownloadedStatus` in `web/src/offline/status.ts` surfaces
per-unit cache state. The ref's course page header is a natural place
to show "download this course for offline". Not required for this
migration; flag that the feature will fit naturally at the top of
`CourseDetail`.

### 5. Anchor links

Grep `#chapter-` across the repo and fix each hit to point at
`/units/<slug>#chapter-<id>`. `ChapterBox` emits
`id={`chapter-${chapter.id}`}`; that id moves to the course page
intact, so internal anchors keep working once the hrefs are
rewritten. External links (bookmarks, Discord posts) just break —
no redirect.

### 6. Lesson list context menu

`createLessonRowContextMenu` (per phase 4) now has two call sites:
the course page's `LessonRow` and whatever else was using it. Verify
the "open in new tab" link still forms a valid URL in both contexts.

### 7. AI transparency log

`web/src/routes/ai-transparency.tsx` — the migration (phases 1–4) is
a "meaningful refactor" under CLAUDE.md's definition. Add a
`TransparencyLogEntry` at the top of "Catalog of AI use" with
today's date, summarizing: new course detail route, `CourseRow`
split into landing card + course page, metadata shape extension.
Short — one paragraph.

### 8. Content author documentation

The new `preview.<locale>.mdx` convention should be documented
somewhere a content author (not an agent) will see them. Candidates:
a comment above the `unitPreviews` glob in
`content/lib/index-builder.ts`, or a note in an existing unit's
directory showing a minimal example. Don't create a new README
without user say-so.

## Verification (whole migration)

Before considering phases 1–5 shippable:

- `pnpm --filter week0-web dev` — walk landing → course page →
  lesson → browser back → course page → landing. No console errors,
  no layout flashes, palette stays consistent across navigation.
- `pnpm --filter week0-web test` + `test:e2e` green.
- `pnpm --filter week0-web storybook` — `CourseCard`,
  `CourseProgress`, `CourseDetail`, `BreadcrumbNav`, `LessonRow`
  stories all render and look correct in both default palettes.
- Hit the course route for every live unit (currently: look at
  `content/units/*`). Each renders without errors even without the
  new `intro` / `preview` fields populated — the fallback from
  phase 3 is doing its job.
- Grep `useCollapsedCourses`, `CollapsedCoursesProvider`,
  `collapsed-context` — all zero hits.
