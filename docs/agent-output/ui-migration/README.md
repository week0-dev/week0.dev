# UI migration — course displays & course page

Target design lives in `ui-refs/index.html` (landing) and
`ui-refs/course.html` (course detail). Both are static Figma-style HTML
exports — pixel references, not framework code. They are **design
references only**; do not copy markup or inline styles verbatim.

The single biggest shift the refs encode isn't visual — it's an added
level of navigation that doesn't currently exist. This plan is scoped to
that shift. Everything else the HTML shows (chrome restyle, hero
redesign, footer) is deliberately out of scope here.

## The one implication that drives everything

Today the site has two levels:

```
/              (landing — CourseRow expands in place to show chapters/lessons)
/units/.../$lesson    (lesson)
```

The refs imply three:

```
/                     (landing — course cards, no inline expansion)
/units/$unit          (course detail page — intro, previews, full lesson list)   ← NEW
/units/.../$lesson    (lesson)
```

Everything in the phases below is a consequence of inserting that middle
level.

## Consequences at a glance

- `CourseRow` splits in half. The expander-with-chapters behaviour on
  landing goes away; chapters move to the new course page.
- A new route `web/src/routes/units/$unitSlug/index.tsx` owns the course
  detail page. Current layout is `units/$unitSlug/$chapterSlug/$lessonSlug.tsx`
  — nesting `$unitSlug/index.tsx` as a sibling is a one-file add.
- `UnitDef` grows. `course.html` renders a course intro, "What you'll
  write" code snippet, "What you'll build" preview, and a duration
  estimate — none of these exist in `content/lib/types.ts` today.
- `CollapsedCoursesContext` (at `web/src/components/CourseRow/collapsed-context.tsx`)
  loses its only consumer. It can be deleted once landing stops expanding.
- Lesson-page back navigation gains a natural target. The current
  `LessonNav` previous/next crosses chapter and unit boundaries; a
  per-course "up" link now has somewhere sensible to go.
- The route tree for TanStack Solid Router gets a new named route;
  anything that links to a unit by slug (breadcrumbs, offline UI,
  `StartLearningModal`) now has a real destination instead of
  `/#chapter-<id>` anchors on the landing page.

## Phases

Order matters — each phase assumes the prior ones have landed.

1. **[01-metadata-shape.md](01-metadata-shape.md)** — extend `UnitDef`
   and the content index so the course page has fields to render. Lowest
   layer; everything else reads from here.
2. **[02-course-route.md](02-course-route.md)** — add
   `web/src/routes/units/$unitSlug/index.tsx` as a skeleton that loads
   the unit and renders a placeholder. No visual work yet; just route
   plumbing and link targets.
3. **[03-course-page-layout.md](03-course-page-layout.md)** — build the
   actual course detail view: breadcrumb + title + progress header, intro
   pane, "What you'll write" / "What you'll build", chapter-sectioned
   lesson list. This is where the ref gets translated.
4. **[04-course-row-split.md](04-course-row-split.md)** — collapse
   `CourseRow` on the landing page down to the card form, remove the
   in-place chapter expansion, delete `collapsed-context.tsx`, point the
   card at the new course route.
5. **[05-cross-references.md](05-cross-references.md)** — follow the
   rename blast radius: `BreadcrumbNav`, `StartLearningModal`, offline
   badge semantics, `LessonNav` back-link, any `#chapter-<id>` anchors
   still floating around.

Phases 1–3 can land behind the fact that nothing links to the new route
yet; phase 4 is the cutover.

Not a goal: backwards compatibility. No redirects for old URL shapes,
no deprecated field aliases, no "both patterns work for one release"
staging. If a bookmark or external link breaks, it breaks.

## What is explicitly NOT in this plan

- Redesigning the lesson page (`LessonArticlePane`, Monaco panes, variant
  UIs). That's a separate migration.
- Restyling `TopBar` / `Footer`. The ref shows a new nav bar, but it
  isn't coupled to the course navigation change; defer.
- Palette changes. `web/src/styles.css` role utilities stay; any new
  color need in these phases adds a role rather than an inline hex.
- Responsive strategy. The refs are fixed 1280px. Each phase below calls
  out the responsive decisions it defers — don't try to solve them all
  up front.
- Interactive behaviour from the ref (scroll effects, hover animations)
  beyond what the current site already does.

## Working style

- The refs are 50k and 39k lines of inline styles each. **Read them for
  shape, not CSS.** Any time an inline `rgb(...)` tempts you, find or add
  a palette role instead.
- `/content/*` stays off-limits per CLAUDE.md. Metadata changes in phase
  1 are structural (new fields, defaults) — don't rewrite blurbs.
- Each phase's doc has a "Verification" section. Finish it before moving
  on; phase 3 in particular is hard to catch regressions in from types
  alone.
