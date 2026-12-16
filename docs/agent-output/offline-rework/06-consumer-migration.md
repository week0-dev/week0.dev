# Phase 06 — migrate every consumer to `import { content } from "@week0/content"`

## Context

After phase 02 collapses `@week0/content` to a single export, every consumer
that imports from `@week0/content/types`, `@week0/content/completion`,
`@week0/content/lesson-link`, `@week0/content/placement`,
`@week0/content/placement-registry`, `@week0/content/site`,
`@week0/content/components/*`, `@week0/content/faq`,
`@week0/content/privacy-policy`, or `@week0/content/terms-of-service` will break
at build time. This phase migrates them.

Parallel to the content migration: consumers that import from
`@week0/metadata/tree`, `@week0/metadata/ids`, `@week0/metadata/sizes`, or
`@week0/metadata/naming` continue to work (phase 01 keeps those subpaths
exported) — but we migrate them anyway so the entire app reaches content through
the single `content` namespace. This gives a single auditing point for anything
content-shaped.

**`web/src/lib/content.ts` deletes.** Its sole reason to exist is to re-export a
subset of `@week0/content` under `~/lib/content` so consumers don't need the
`@week0` prefix. The new namespace is ergonomic enough that the shim is pure
noise.

## Migration pattern

Everywhere `@week0/content/<sub>` is imported, rewrite to the namespace form:

| Before                                                                            | After                                                                                                |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `import { SITE_NAME } from "@week0/content"`                                      | `import { content } from "@week0/content"; content.site.SITE_NAME`                                   |
| `import { CompletionContext } from "@week0/content/completion"`                   | `content.contexts.Completion`                                                                        |
| `import { LessonLinkContext, type LessonId } from "@week0/content/lesson-link"`   | `content.contexts.LessonLink` + `import type { LessonId } from "@week0/content"`                     |
| `import { getPlacementTest } from "@week0/content/placement-registry"`            | `content.placement.get(...)`                                                                         |
| `import { PlacementQuestion } from "@week0/content/components/PlacementQuestion"` | `content.components.PlacementQuestion`                                                               |
| `import { createContentRegistry } from "@week0/content"`                          | gone — `content.index.get(locale)` returns the index directly                                        |
| `import { findLesson, iterLessons } from "@week0/metadata/tree"`                  | `content.findLesson`, `content.iterLessons`                                                          |
| `import { parseSegment, stripOrderPrefix } from "@week0/metadata/naming"`         | Build-plugin-only paths stay on the subpath (naming.mjs is pure utility); app code stops needing it. |

Types import from the package root:

```ts
import { content, type LessonDef, type IndexedLesson } from "@week0/content";
```

Runtime values go through the namespace; types live alongside.

Values that happen to also be bundle call sites change further:

| Before (lesson.Body eager)                  | After (loader + loader data)                                 |
| ------------------------------------------- | ------------------------------------------------------------ |
| `<Body />` where `const Body = lesson.Body` | `<Body />` where `const Body = Route.useLoaderData()().Body` |
| `index.starters[id].contents`               | `const { files } = await content.loadStarter(id)`            |
| `index.completedProjects[id].contents`      | `const { files } = await content.loadCompletedProject(id)`   |

## File-by-file

Below is the full migration list from the explore pass, grouped by module. Ones
where only types imports change are mostly mechanical; the handful that touched
`lesson.Body` / `starters[id].contents` also change route-loader shapes.

### `web/src/` — SEO / head / metadata

- `web/src/lib/alternates.ts` — currently reads `@week0/metadata`; swap for
  `content.iterLessons()` / `content.index.get(locale)`.
- `web/src/lib/page-head.ts` — `SITE_NAME` → `content.site.SITE_NAME`.
- `web/src/lib/jsonld.ts` — site constants + type imports.
- `web/src/lib/content.ts` — **delete**. Consumers import from `@week0/content`
  directly.
- `web/src/lib/starters.ts` — `resolveStarter(id)` becomes an async wrapper over
  `content.loadStarter(id)`.
- `web/src/lib/completedProjects.ts` — `resolveCompletedProject(id)` becomes
  async over `content.loadCompletedProject(id)`.

### `web/src/routes/` — all route handlers

- `routes/index.tsx`, `routes/units/$unitSlug/index.tsx` — site constants.
- `routes/units/$unitSlug/$chapterSlug/$lessonSlug.tsx` — the big one. `loader`
  returns `{ ..., Body, starterSeed? }`. Component reads
  `Route.useLoaderData()().Body`, passes down to each `*LessonView`.
  `resolveStarter(starterId)` moves out of `CodeLessonView`/`WireLessonView`
  back into the loader. Imports switch to `content.*`.
- `routes/faq.tsx`, `routes/faq[.]md.tsx`, `routes/privacy-policy.tsx`,
  `routes/privacy-policy[.]md.tsx`, `routes/terms-of-service.tsx`,
  `routes/terms-of-service[.]md.tsx` — these currently import
  `FaqBody`/`PrivacyPolicyBody`/`TermsOfServiceBody` from the removed subpath
  exports. Switch to `content.loadLessonBody("static/faq", locale)` (or a
  dedicated `content.loadStaticPage(slug, locale)` helper added to the namespace
  — depends on whether we fold the three static pages into the lesson glob or
  treat them as their own category; recommend the latter to keep "lessons"
  meaning "course content").
- `routes/placement.tsx` — placement-registry + types + `PlacementQuestion` all
  go through `content.placement` and `content.components`.
- `routes/sitemap[.]xml.tsx` — `content.index.get(locale)`.
- `routes/llms[.]txt.tsx` — site constants + index enumeration.
- `routes/dev/record.tsx` — `content.iterLessons()`.
- `routes/api/content/md/$unitSlug/$chapterSlug/$lessonSlug.tsx` —
  `content.iterLessons()`, `await content.loadLessonBody(...)`, pass through
  `renderToMarkdown` (per CLAUDE.md's markdown- projection guidance).
- `routes/og/preview[.]png.tsx` — site constants + `content.index`.

### `packages/` — downstream packages

- `packages/jsonld/src/index.ts` — site constants + types. This package can keep
  its current shape; its `import` just changes path.
- `packages/quiz/src/*` — imports `QuizQuestion` and its subtypes. Pure type
  imports, mechanical rename.
- `packages/editor/src/Shared/CompletionSentinel/CompletionSentinel.tsx` —
  `useCompletion` → `const ctx = useContext(content.contexts.Completion)`. Or
  expose `content.hooks.useCompletion()` alongside the context. Recommend adding
  a `content.hooks` subnamespace so consumers don't need `useContext`
  boilerplate:
  ```ts
  content.hooks = { useCompletion(): CompletionCtx | null; useLessonLinkResolver(): LessonLinkResolver | null };
  ```
- `packages/metadata` call sites in `web/vite-plugins/*` — `stripOrderPrefix`,
  `parseSegment` from `@week0/metadata/naming` stay (build-only utility).
  Document in `packages/metadata` `package.json` that `./naming` is for build
  tooling only.
- `packages/execution/node/fixtures/providers.ts`,
  `packages/execution/node/tests/wpilib/wpilib-pipeline.test.ts` — these read
  `JDK_PIN`/`WPILIB_PIN`/`PRACTICE_FIELD_PIN`, already slated for replacement by
  phase 00 with the staged-manifest file. No content migration needed here.

### `content/` (the authored tree)

Lesson MDX files import components from `@week0/ui`, `@week0/icons`, etc. —
those don't change. Some MDX files may import `Figure` / `YouTube` /
`CoordinateGrid` from the removed `@week0/content/components/*` subpaths.
Rewrite to `import { content } from "@week0/content"; ...` and use
`content.components.Figure` etc. Since authors own content voice, only do the
mechanical import rewrites here — don't touch prose.

### Offline wiring

- `web/src/offline/prefetcher.ts` — already rewritten in phase 04.
- `web/src/offline/OfflineModal.tsx` — rewritten in phase 05.
- `web/src/offline/lesson-deps.ts` — deleted in phase 04.
- `web/src/offline/status.ts` — new hooks added in phase 05; imports reference
  `content.*` and `offline.*`.
- `web/src/offline/size-manifest.ts` — becomes `lesson-manifest.ts` (naming
  aligns with the expanded manifest shape); fetches `/lesson-manifest.json` from
  phase 02.

## Verification

- `grep -rn 'from "@week0/content/' web/ packages/ content/` returns empty.
  `@week0/content` has no subpath exports left; any stale import is a build
  error.
- `grep -rn 'from "~/lib/content"' web/` returns empty. `web/src/lib/content.ts`
  is deleted.
- `grep -rn 'from "@week0/metadata/\(tree\|ids\|sizes\)"' web/ packages/`
  returns empty. Build tooling still imports `@week0/metadata/naming`; that's
  fine.
- `pnpm --filter week0-web build` succeeds. Bundle analysis: the splash page
  chunk (home route) doesn't import any MDX body, any three.js, any starter
  file. `pnpm --filter week0-web analyze` (vite-bundle-visualizer) shows a
  per-body chunk per lesson.
- `pnpm --filter week0-web test` + `test:e2e` pass. The lesson-route Playwright
  tests catch any broken loader/prop plumbing.
- `just dev`, click through every variant (reading, code, quiz, wire, simulate,
  practice). Each renders correctly. Monaco loads, compiler runs, recordings
  play, placement works, FAQ/privacy/ terms render.
- OG previews on `?debug` for a lesson still render (uses
  `content.index.get()`).
- Storybook for the quiz package still renders every question type (the
  type-only import rename doesn't break it).
