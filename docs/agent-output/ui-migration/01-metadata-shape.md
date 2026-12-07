# Phase 1 — Metadata shape

Extend the content model so the new course page has fields to render.
No UI work in this phase; this is purely types + index builder.

## What the ref needs that today's shape doesn't

From `ui-refs/course.html` (Course 02 — Introduction to Java Programming):

| Rendered in ref                          | Available today?                                                 |
| ---------------------------------------- | ---------------------------------------------------------------- |
| "Course 02" numbering                    | Derivable from `unit.order` — no new field.                      |
| Progress ("9/70 done")                   | Yes — `lesson.status` across chapters, already in `CourseRow`.   |
| Metadata ("~70 lessons · ~11h")          | Partial — count is derivable; total duration needs summing.      |
| Course intro + "what you'll write/build" | **No.** `UnitDef.blurb` is one line for the landing card.        |
| Section/chapter list                     | Yes — `IndexedChapter[]` already carries titles + descriptions.  |
| Essential vs optional lesson marker      | Yes — `lesson.importance` + `ImportanceBadge` already handle it. |

## Changes to `content/lib/types.ts`

`UnitDef` doesn't grow a structured preview shape. Instead, each unit
optionally ships a free-form `preview.<locale>.mdx` body that the
course page renders inside a prose container. Authors decide what goes
in it — intro prose, a code snippet, a screenshot, a diagram, nothing
at all. The type file stays close to what it is today; the shape work
happens in the index builder.

```ts
export type UnitDef = {
  id: string;
  title: string;
  blurb: string;  // existing — one-liner for landing card
};
```

No new fields on `UnitDef`. The preview is a sibling file, not a
metadata field — same way lesson bodies are siblings of
`meta.<locale>.ts`, not inlined into `LessonDef`.

## Changes to `content/lib/index-builder.ts`

Two additions:

1. **Load `preview.<locale>.mdx` per unit** via a new glob, mirroring
   the lesson-body pattern (`../units/*/*/*/body.*.mdx`):

   ```ts
   const unitPreviews = import.meta.glob<Component>(
     "../units/*/preview.*.mdx",
     { eager: true, import: "default" },
   );
   ```

   Eager + default-import so SSR renders without a hydration fallback,
   same reason the lesson bodies are eager.

2. **Expose the preview on `IndexedUnit`** as an optional component,
   plus pre-compute aggregates so `CourseRow` / course header don't
   re-sum on every render:

   ```ts
   export type IndexedUnit = UnitDef & {
     order: number;
     slug: string;
     chapters: IndexedChapter[];
     Preview?: Component;              // NEW — undefined if no preview.<locale>.mdx
     totals: {
       lessonCount: number;
       estMinutes: number | undefined; // undefined if any lesson lacks estMinutes
     };
   };
   ```

   `Preview` is resolved per-locale during index build (same locale
   fan-out as lesson bodies). Units without a preview file simply
   have `Preview === undefined`, and phase 3's course page omits the
   section — no empty frame.

   `totals` is static per-content-build; hoist it out of the render
   path. The existing `progress` on `CourseRow` stays computed at
   render time (status is per-user, not static).

## MDX authoring surface

A content author gets access to the same MDX provider the lesson
bodies use (`MarkdownRenderContext` from `@week0/markdown`). That
means `<Code>`, `<Note>`, `<Info>`, images, etc. all work inside the
preview MDX with no extra plumbing. If a specific unit's preview
wants to render a snippet from its own `CompletedProjectDef`, the
MDX can import it directly — no need for a dedicated `buildProjectId`
field in the metadata.

## What does NOT change

- `ChapterDef` — the ref renders chapters as section headings with the
  fields that already exist (`title`, `description`, `additionalInfo`).
- `LessonDef` — `importance`, `estMinutes`, and `kind` all map 1:1 to
  the ref.
- `/content/*` prose. Adding a `preview.<locale>.mdx` to an existing
  unit is content-author work, not an agent one. Units without a
  preview file render the fallback (phase 3).

## Verification

- `pnpm typecheck` passes at the workspace root.
- `pnpm --filter @week0/metadata codegen` runs clean (shouldn't be
  affected — `lesson-ids.generated.ts` only cares about slugs, but
  confirm).
- `pnpm --filter week0-web test` passes — the storybook project exercises
  `CourseRow.stories.tsx` which constructs an `IndexedUnit`; update the
  story factory to include `totals` and leave `Preview` unset.

## Open question

- `totals.estMinutes` — return raw minutes and let the view format, or
  pre-compute "~11h" at index time? Raw minutes keeps the index dumb
  and lets different surfaces (card, course header, tooltip) format
  differently. Default: raw.
