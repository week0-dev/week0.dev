# Phase 01 — move all content "code" into `@week0/metadata`

## Context

`@week0/content` currently ships eleven subpath exports. `@week0/metadata` ships
four. All of them are "real code" — types, define helpers, Solid components,
contexts, site constants, index builders — that happens to live under
`/content/lib/` alongside authored lesson files. Mixing them means a lesson
author browsing `/content/` sees a dozen TypeScript files they shouldn't touch.

**End state for the content tree:** authors open `/content/` and see only
lessons, starters, completed-projects, placement tests, snippets, and three
static-page MDX folders. One TypeScript file remains (`lib/index.ts`) — covered
by phase 02. Every other `.ts`/`.tsx` under `/content/lib/` moves to
`packages/metadata/src/`.

## End state

```
packages/metadata/
├── package.json
├── scripts/
│   └── gen-lesson-ids.mjs                   (unchanged)
└── src/
    ├── naming.mjs                           (unchanged)
    ├── tree.ts                              (unchanged)
    ├── sizes.ts                             (unchanged)
    ├── lesson-ids.generated.ts              (unchanged, codegen output)
    ├── types.ts                             (moved from content/lib/types.ts)
    ├── define.ts                            (moved from content/lib/define.ts)
    ├── site.ts                              (moved from content/lib/site.ts)
    ├── placement.ts                         (moved from content/lib/placement.ts)
    ├── placement-registry.ts                (moved from content/lib/placement-registry.ts)
    ├── completion.ts                        (moved from content/lib/completion.ts)
    ├── lesson-link.ts                       (moved from content/lib/lesson-link.ts)
    ├── registry.ts                          (new — pure buildRegistry() split out of index-builder.ts)
    ├── indexed-types.ts                     (new — IndexedLesson/IndexedUnit/etc extracted from index-builder.ts)
    ├── defer.tsx                            (new — viewport-gated render boundary)
    ├── bundle-deps.ts                       (new — lesson kind → BundleKind[] default mapping)
    ├── content-namespace.ts                 (new — createContent() factory)
    └── components/
        ├── LessonLink.tsx
        ├── MarkCompletion.tsx
        ├── PlacementQuestion.tsx
        ├── InlineMarkdown.tsx
        ├── Figure.tsx
        ├── CoordinateGrid.tsx
        └── YouTube.tsx                       (all moved from content/lib/components/)
```

The `@week0/content` package shrinks to just `/content/package.json` +
`/content/lib/index.ts` (next phase) plus the authored tree.

## File-by-file

### Moves (import-target moves — see CLAUDE.md "Moving files")

Warn in chat before running, grep for inbound references, verify with `just dev`
after. For each file, the content is unchanged but imports inside the moved file
must switch from relative to `@week0/metadata/*` where appropriate.

1. `content/lib/types.ts` → `packages/metadata/src/types.ts`.
2. `content/lib/define.ts` → `packages/metadata/src/define.ts` (updates its
   import of `./types` to stay relative).
3. `content/lib/site.ts` → `packages/metadata/src/site.ts`.
4. `content/lib/placement.ts` → `packages/metadata/src/placement.ts`.
5. `content/lib/placement-registry.ts` →
   `packages/metadata/src/placement-registry.ts`. **Caveat:** its
   `import.meta.glob("../placement/*.ts", ...)` currently resolves relative to
   `/content/lib/`. After the move it must glob
   `"../../../content/placement/*.ts"`. Verify with `just dev` — Vite resolves
   globs at build time against the calling file's location.
6. `content/lib/completion.ts` → `packages/metadata/src/completion.ts`.
7. `content/lib/lesson-link.ts` → `packages/metadata/src/lesson-link.ts` (its
   `import { LessonId } from "@week0/metadata/ids"` stays — now it's a
   sibling-file import of `./lesson-ids.generated`).
8. `content/lib/components/*` → `packages/metadata/src/components/*`.

### Split

`content/lib/index-builder.ts` splits into three files:

- **`packages/metadata/src/indexed-types.ts`** — every `Indexed*` type (lines
  25–94 of the old file). Pure type definitions, no runtime.
- **`packages/metadata/src/registry.ts`** — the `collectBuckets()` /
  `buildIndex()` / `createContentRegistry()` logic, but **without** the
  `import.meta.glob` calls. Accepts the globbed records as a parameter:
  ```ts
  export type RegistryInputs = {
    unitModules: Record<string, UnitDef>;
    unitBlurbs: Record<string, Component>;
    unitPreviews: Record<string, Component>;
    unitPreviewsTsx: Record<string, Component>;
    chapterModules: Record<string, ChapterDef>;
    lessonMetas: Record<string, LessonDef>;
    // For bodies / questions / starter files / completed-project files —
    // now a map of loader thunks, not eager values:
    lessonBodyLoaders: Record<string, () => Promise<Component>>;
    quizQuestionsLoaders: Record<string, () => Promise<readonly QuizQuestion[]>>;
    starterModules: Record<string, StarterDef>;
    starterFileLoaders: Record<string, () => Promise<string>>;
    completedProjectModules: Record<string, CompletedProjectDef>;
    completedProjectFileLoaders: Record<string, () => Promise<string>>;
  };
  export function createContentRegistry(
    opts: { baseLocale: string; inputs: RegistryInputs },
  ): {
    getContentIndex(locale: string): ContentIndex;
    loadLessonBody(unitSlug: string, chapterSlug: string, lessonSlug: string, locale: string): Promise<Component>;
    loadQuizQuestions(...): Promise<readonly QuizQuestion[]>;
    loadStarter(starterId: string): Promise<IndexedStarter>;
    loadCompletedProject(id: string): Promise<IndexedCompletedProject>;
  };
  ```
  `IndexedLesson` loses its `Body: Component` field (moves to
  `loadLessonBody()`). `IndexedQuizLesson` loses `questions`. Each
  `IndexedStarter` loses its materialized `contents`. See phase 02 for how
  loaders are built from `import.meta.glob(..., { eager: false })`.
- **The existing file** at `content/lib/index-builder.ts` is deleted along with
  the rest of the move.

### New

- **`packages/metadata/src/defer.tsx`** — viewport-gated render boundary:

  ```tsx
  // in a body.en.mdx:
  import { lazy, Suspense } from "solid-js";
  const ThreeDemo = lazy(() => import("@week0/ui/three-demo"));

  <Defer rootMargin="200px">
    <Suspense fallback={<SkeletonBlock />}>
      <ThreeDemo />
    </Suspense>
  </Defer>;
  ```

  Implementation: during SSR (`isServer`) renders children immediately so
  crawlers / `/llms.txt` / markdown projection see real content. On the client,
  renders a zero-height sentinel; mounts children after `IntersectionObserver`
  fires. Takes `rootMargin`, `minHeight`, and optional `fallback` props.

- **`packages/metadata/src/bundle-deps.ts`** — pure mapping from `LessonKind` to
  `BundleKind[]`. Reads `BundleKind` from `@week0/kv/keys` (new package from
  phase 00).

  ```ts
  import type { BundleKind } from "@week0/kv/keys";
  import type { LessonKind } from "./types";
  export function bundlesForKind(kind: LessonKind): readonly BundleKind[] {
    switch (kind) {
      case "simulate":
        return ["ristretto", "jdk", "wpilib", "practice-field"];
      case "code":
      case "console":
      case "practice":
      case "sim":
        return ["ristretto", "jdk"];
      case "reading":
      case "quiz":
      case "wire":
        return [];
    }
  }
  ```

  A lesson can override by setting `bundles` in its meta (type update in
  `types.ts`: optional `bundles?: readonly BundleKind[]` on `LessonBase`).

- **`packages/metadata/src/content-namespace.ts`** — factory that builds the
  `content` namespace from a registry + loaders. Called by
  `/content/lib/index.ts` (phase 02):
  ```ts
  export function createContent(opts: {
    registry: ReturnType<typeof createContentRegistry>;
    baseLocale: string;
  }) {
    return {
      site: {
        SITE_NAME,
        SITE_TAGLINE,
        SITE_DESCRIPTION,
        SITE_LOGO_PATH,
        DISCORD_URL,
        GITHUB_URL,
      },
      index: { get: opts.registry.getContentIndex },
      findLesson,
      iterLessons,
      findAdjacentLessons,
      findNextMatchingLesson,
      loadLessonBody: opts.registry.loadLessonBody,
      loadQuizQuestions: opts.registry.loadQuizQuestions,
      loadStarter: opts.registry.loadStarter,
      loadCompletedProject: opts.registry.loadCompletedProject,
      lessonBundles: (lesson) => lesson.bundles ?? bundlesForKind(lesson.kind),
      components: {
        LessonLink,
        MarkCompletion,
        Figure,
        YouTube,
        CoordinateGrid,
        InlineMarkdown,
        PlacementQuestion,
        Defer,
      },
      contexts: {
        Completion: CompletionContext,
        LessonLink: LessonLinkContext,
      },
      define: {
        lesson: defineLesson,
        unit: defineUnit,
        chapter: defineChapter,
        starter: defineStarter,
        project: defineCompletedProject,
        simulator: defineSimulator,
        question: defineQuestion,
        snippet: defineSnippet,
        placement: definePlacementTest,
        placementEntry: definePlacementEntry,
      },
      placement: { get: getPlacementTest, list: listPlacementTests },
    };
  }
  export type Content = ReturnType<typeof createContent>;
  ```
  Type-level re-exports (`LessonDef`, `LessonKind`, `IndexedLesson`,
  `IndexedUnit`, etc.) are exported alongside from the same file so
  `import type { LessonDef } from "@week0/content"` keeps working.

### Package wiring

- `packages/metadata/package.json` — add runtime deps on `solid-js`,
  `@mdx-js/solid` (components use JSX/MDX helpers). Keep existing `./naming`,
  `./tree`, `./ids`, `./sizes` subpaths exported through phase 06 so migration
  can run file-by-file without breakage.
- `/content/package.json` — stays, but its dependency list grows
  `@week0/metadata` as a workspace dep. Its `exports` map doesn't change yet —
  phase 02 collapses it.

## Verification

- `pnpm --filter @week0/metadata typecheck` passes.
- `pnpm --filter week0-web build` still succeeds. Consumer imports still point
  at the old paths (`@week0/content/types`, etc.) — `@week0/content` re-exports
  from `@week0/metadata` until phase 06 flips the imports. This phase introduces
  no consumer breakage.
- `just dev` boots, a lesson route renders. Nothing user-visible changes.
- `grep -rn 'from "@week0/content' web/ packages/ content/` shows the same count
  as before (not switched yet) — phase 06 will drive this to zero.
