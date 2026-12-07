# Phase 2 — Course detail route

Add the route that the new course page will live at, wired to data but
with a placeholder view. Keeps route plumbing separate from layout work
in phase 3.

## File to add

`web/src/routes/units/$unitSlug/index.tsx`

TanStack Solid Router picks this up as the index of the `units/$unitSlug`
segment, so lesson URLs (`$unitSlug/$chapterSlug/$lessonSlug`) keep
working and `/units/$unitSlug` resolves to the new file.

## Shape

```tsx
import { createFileRoute, notFound } from "@tanstack/solid-router";
import { getContentIndex } from "~/lib/content";

export const Route = createFileRoute("/units/$unitSlug/")({
  loader: async ({ params }) => {
    const index = await getContentIndex(/* locale */);
    const unit = index.units.find((u) => u.slug === params.unitSlug);
    if (!unit) throw notFound();
    return { unit };
  },
  component: CourseDetailPage,
  notFoundComponent: () => <CourseNotFound />,
});

function CourseDetailPage() {
  const { unit } = Route.useLoaderData()();
  // Placeholder — phase 3 fills this in.
  return (
    <div class="grid h-screen grid-rows-[auto_1fr]">
      <TopBar crumbs={[{ label: unit.title, href: "" }]} />
      <main class="mx-auto w-full max-w-5xl px-6 py-10">
        <h1 class="text-3xl font-semibold">{unit.title}</h1>
        <p class="mt-2 text-foreground-muted">{unit.blurb}</p>
      </main>
    </div>
  );
}
```

Notes:

- `getContentIndex` is the same source lessons use
  (`web/src/lib/content.ts`). Locale wiring matches the existing lesson
  route — mirror whatever it does rather than inventing a new pattern.
- The `TopBar` + grid shell matches
  `web/src/routes/units/$unitSlug/$chapterSlug/$lessonSlug.tsx`. Using
  the same shell keeps chrome consistent and avoids a layout flash when
  the user clicks from course → lesson.
- `notFound()` on a missing slug (e.g. user hand-types a URL). The
  existing lesson route uses the same pattern.

## i18n

Follow the lesson route for locale prefixing. Links to this route from
other components must go through `localizeHref("/units/<slug>")`. The
course page itself doesn't need to do anything locale-specific in phase
2; phase 3 pulls localized content fields.

## What this phase does NOT do

- No layout, no sections, no header progress bar. That is all phase 3.
- No link from anywhere else yet. The landing page still runs the
  expand-in-place `CourseRow` — the new route is reachable only by
  direct URL until phase 4. This is deliberate: lets phase 3 be
  iterated on without regressing the live landing page.
- No breadcrumb link from the lesson page back to the course. Add in
  phase 5 once the destination is finished.

## Verification

- `pnpm --filter week0-web dev` — hit `http://localhost:5173/units/week0`
  (or whichever unit slug is live). Should render title + blurb inside
  the normal chrome.
- `/units/does-not-exist` should 404 via `notFoundComponent`.
- `pnpm --filter week0-web test:e2e` — existing lesson e2e should not
  regress. If an e2e asserts on navigation into a unit slug, update the
  expectation to allow for the new intermediate page (or route it
  around until phase 4).
- `pnpm --filter week0-web typecheck`.

## Open questions

- Should the course route prefetch the first lesson's bundle? The
  lesson page lazily loads Monaco / wasm; prefetching from the course
  page could make the first click feel instant. Defer until phase 3 is
  landed and we can measure.
