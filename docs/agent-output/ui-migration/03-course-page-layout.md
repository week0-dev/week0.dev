# Phase 3 — Course page layout

Fill in the course detail view the ref (`ui-refs/course.html`) describes.
This is the only phase where the ref carries real design weight — read
it for proportions, hierarchy, and what-goes-next-to-what, not for CSS.

## Sections in order (per the ref)

1. **Breadcrumb / back link** — "All courses" ← → unit title. Lives
   inside `TopBar`; the route already passes `crumbs`. See phase 5 for
   the full crumb chain.
2. **Course header**
   - Course number — formatted from `unit.order` (e.g. "Course 02").
     Pad to two digits to match the ref.
   - Title (`unit.title`).
   - Progress — reuse the `CourseProgress` component extracted from
     `CourseRow` (see phase 4). Same bar, same hover card.
   - Metadata — `~{totals.lessonCount} lessons · ~{formatDuration(totals.estMinutes)}`.
3. **Preview** — if `unit.Preview` is defined (phase 1's
   `preview.<locale>.mdx`), render `<Dynamic component={unit.Preview} />`
   inside a `.prose` container wired to `MarkdownRenderContext` (same
   provider lesson bodies use). The ref's "intro + what you'll
   write + what you'll build" is one MDX body — the author decides
   what goes in it. No special-cased blocks in this phase; whatever
   components the preview MDX imports just work.

   If `unit.Preview` is undefined, skip this section entirely — the
   lesson list flows directly under the header.

4. **Chapter-sectioned lesson list** — one section per chapter. Each
   section:
   - Chapter title + description header. Keep the current
     `ChapterBox` visual language (uppercase small caps for the
     title, muted description) so this doesn't visually drift from
     the rest of the app.
   - Lesson rows — reuse `LessonRow` from the current `CourseRow`.
     Phase 4 will extract it; this phase imports from the
     post-extraction path.
   - The `additionalInfo` info-icon hover from `ChapterBox` carries
     over unchanged.

## Preview MDX responsibilities

Everything that was previously split across "intro", "what you'll
write", and "what you'll build" fields is now the preview MDX's job.
That is a feature: it lets each course author shape the top of the
page differently — prose-heavy for a theory course, snippet-heavy for
a coding course, screenshot-heavy for a hardware course. The ref's
Course 02 layout (prose + code + terminal preview) is one valid
expansion; it's not the template.

If a future course's preview MDX wants to show a representative file
from its `CompletedProjectDef`, it imports the project directly from
`@week0/content` and renders it in a `<Code>` block. No metadata
plumbing needed.

## Styling

- Palette roles only. The ref uses dark backgrounds everywhere
  (`rgb(23, 22, 22)`-ish) — that's `bg-background`. Code backdrops are
  `bg-editor-background`. Muted body text is `text-foreground-muted`.
  Subtle meta text is `text-foreground-subtle`. The red "DEVELOPMENT"
  badge in the ref is `text-diagnostic-error` / border variant.
- No raw color utilities (per `CLAUDE.md`). If a role is missing,
  propose it in `web/src/styles.css` + `@week0/themes` first, don't
  inline a hex.
- Column widths: center at `max-w-5xl mx-auto`. Lesson list spans the
  full column; preview blocks sit side-by-side on `md+` and stack
  below.

## Components to add / change

New, in `web/src/components/CourseDetail/`:

- `CourseDetail.tsx` — composes everything above. Reads `IndexedUnit`,
  renders the sections. Stateless (no context reads beyond what
  `LessonRow` already does).
- `CourseDetail.stories.tsx` — three stories: with preview (MDX
  mounted), without preview (header → lesson list), in-progress
  (progress bar partial).

Shared:

- `formatDuration(minutes: number | undefined): string` — util in
  `web/src/lib/`. "11h", "45m", "—" for undefined. Reused by the
  landing card (phase 4).

Do not add anything to `packages/ui` for this phase. `CourseDetail`
reads unit shape, which is app data, not a headless primitive. The
`<Code>` block it uses is already in `@week0/ui`.

## What this phase does NOT do

- Does not change the landing page. `CourseRow` still expands in
  place; the course route is still unlinked.
- Does not add tabs / filters inside the course page. The ref is a
  static snapshot — if the design needs filters later, that's a
  follow-up.
- Does not design a mobile layout. Leave the course page at
  `max-w-5xl`; narrow viewports stack naturally. Phase 4's landing
  changes are where mobile needs more thought.

## Verification

- Pull the page up locally at `/units/<slug>` for a unit **with** and
  **without** a `preview.<locale>.mdx`. Fallback (no preview section)
  is the main thing to eyeball.
- Click through to a lesson from the lesson list. Back navigation
  (browser back) should land on the course page.
- `pnpm --filter week0-web test:e2e` — add a spec that visits
  `/units/<slug>` and confirms the lesson list renders.
- Visual check against `ui-refs/course.html` for proportions and
  hierarchy — not pixel diff. The ref is 1280px only; we don't match
  that at smaller widths.
- Dark + light palette both render correctly. Try at least one
  non-default palette (`@week0/themes` catalog has several).
