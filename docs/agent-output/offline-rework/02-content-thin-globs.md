# Phase 02 — collapse `@week0/content` to a thin globs-only layer

## Context

Phase 01 moved every piece of "code" out of `/content/lib/`. This phase
collapses what remains:

- `/content/lib/index.ts` is the **only** TypeScript file under `/content/`. It
  owns the `import.meta.glob` calls (globs must live near the files they match
  so Vite can resolve them relatively) and passes their output into
  `createContent()` from `@week0/metadata`.
- Globs switch from `{ eager: true }` to `{ eager: false }` for per-lesson
  assets — bodies, quiz questions, starter files, completed-project files.
  Metadata globs (unit._.ts, chapter._.ts, meta._.ts, blurb._.mdx,
  preview.*.mdx|.tsx) stay eager because the content index must be synchronously
  enumerable for routing, sitemaps, OG previews, and nav rendering.
- The `.faq`/`.privacy-policy`/`.terms-of-service` subpath exports disappear;
  those MDX bodies are discovered by the standard glob and consumed through
  `content.loadLessonBody()` or a dedicated static- page loader.
- `IndexedLesson` loses its materialized `Body: Component` field. Call sites
  that today pass `lesson.Body` as a prop switch to awaiting
  `content.loadLessonBody(...)` in the route loader and passing the resolved
  component down (see phase 06).

## End state

```
/content/
├── package.json             # @week0/content, single `.` export
├── lib/
│   └── index.ts             # import.meta.glob + createContent() wiring
├── units/                   # authored
├── starters/                # authored
├── completed-projects/      # authored
├── placement/               # authored
├── snippets/                # authored
├── faq/                     # authored (body.en.mdx discovered by glob)
├── privacy_policy/          # authored
└── terms_of_service/        # authored
```

`/content/package.json` `exports` map becomes:

```jsonc
{
  "exports": {
    ".": "./lib/index.ts",
  },
}
```

Nothing else.

## File-by-file

### `/content/lib/index.ts` (new, replaces everything under `/content/lib/`)

Three responsibilities:

1. Call `import.meta.glob` for every content file kind.
2. Build loader thunks for the lazy categories.
3. Pass everything into `createContent()` and export the resulting namespace.

```ts
import { createContentRegistry } from "@week0/metadata/registry";
import { createContent } from "@week0/metadata/content-namespace";
import type {
  ChapterDef,
  CompletedProjectDef,
  Component,
  LessonDef,
  QuizQuestion,
  StarterDef,
  UnitDef,
} from "@week0/metadata/types";

// Eager — metadata always ships with the bundle.
const unitModules = import.meta.glob<UnitDef>("../units/*/unit.*.ts", {
  eager: true,
  import: "default",
});
const unitBlurbs = import.meta.glob<Component>("../units/*/blurb.*.mdx", {
  eager: true,
  import: "default",
});
const unitPreviews = import.meta.glob<Component>("../units/*/preview.*.mdx", {
  eager: true,
  import: "default",
});
const unitPreviewsTsx = import.meta.glob<Component>(
  "../units/*/preview.*.tsx",
  { eager: true, import: "default" },
);
const chapterModules = import.meta.glob<ChapterDef>(
  "../units/*/*/chapter.*.ts",
  { eager: true, import: "default" },
);
const lessonMetas = import.meta.glob<LessonDef>("../units/*/*/*/meta.*.ts", {
  eager: true,
  import: "meta",
});
const starterModules = import.meta.glob<StarterDef>(
  "../starters/*/*/starter.ts",
  { eager: true, import: "default" },
);
const completedProjectModules = import.meta.glob<CompletedProjectDef>(
  "../completed-projects/*/*/project.ts",
  { eager: true, import: "default" },
);

// Lazy — one Vite chunk per file; only pulled when loader is called.
const lessonBodyLoaders = import.meta.glob<Component>(
  "../units/*/*/*/body.*.mdx",
  { import: "default" },
);
const quizQuestionsLoaders = import.meta.glob<readonly QuizQuestion[]>(
  "../units/*/*/*/body.*.tsx",
  { import: "default" },
);
const starterFileLoaders = import.meta.glob<string>(
  "../starters/*/*/*.{java,md,json,txt}",
  { query: "?raw", import: "default" },
);
const completedProjectFileLoaders = import.meta.glob<string>(
  "../completed-projects/*/*/*.{java,md,json,txt}",
  { query: "?raw", import: "default" },
);

const registry = createContentRegistry({
  baseLocale: import.meta.env.VITE_BASE_LOCALE ?? "en",
  inputs: {
    unitModules,
    unitBlurbs,
    unitPreviews,
    unitPreviewsTsx,
    chapterModules,
    lessonMetas,
    lessonBodyLoaders,
    quizQuestionsLoaders,
    starterModules,
    starterFileLoaders,
    completedProjectModules,
    completedProjectFileLoaders,
  },
});

export const content = createContent({ registry, baseLocale: "en" });
export type Content = typeof content;

// Pass-through types so `import type { … } from "@week0/content"` works.
export type {
  LessonDef,
  LessonKind,
  LessonImportance,
  LessonStatus,
  LessonBase,
  ReadingLessonDef,
  CodeLessonDef,
  ConsoleLessonDef,
  PracticeLessonDef,
  SimLessonDef,
  QuizLessonDef,
  WireLessonDef,
  SimulateLessonDef,
  StarterDef,
  CompletedProjectDef,
  SimulatorDef,
  ChapterDef,
  UnitDef,
  UnitSectionDef,
  SnippetDef,
  QuizQuestion,
  MultipleChoiceQuestion,
  DragReorderQuestion,
  CodeUnitTestQuestion,
  CodeMarkdownQuestion,
  PlacementTestDef,
  PlacementQuestionEntry,
  IndexedLesson,
  IndexedNonQuizLesson,
  IndexedQuizLesson,
  IndexedChapter,
  IndexedUnit,
  IndexedStarter,
  IndexedCompletedProject,
  ContentIndex,
  LessonLocation,
  ResolvedLessonLink,
  LessonLinkResolver,
  CompletionCtx,
  LessonId,
} from "@week0/metadata";

// Base locale used to construct the registry. Exported so SSR entry
// can read it without reimplementing the env lookup.
export const BASE_LOCALE = "en";
```

The baseLocale duplication (`import.meta.env` vs the hardcoded "en") is
deliberate: Paraglide's `baseLocale` is `"en"` project-wide, but we don't want
to import `~/paraglide/runtime` from `/content/` (circular). The
`VITE_BASE_LOCALE` var defaults to `"en"` and is unset in practice.

### Delete from `/content/`

- All eleven files under `content/lib/` other than the new `index.ts`. Their
  contents moved in phase 01.
- The subpath exports in `package.json` for `./types`, `./define`,
  `./completion`, `./lesson-link`, `./placement`, `./placement-registry`,
  `./site`, `./index-builder`, `./components/*`, `./faq`, `./privacy-policy`,
  `./terms-of-service`. They're folded into the single `.` export; types still
  resolve because they're re-exported from the `.` entry.

### Registry updates in `@week0/metadata/registry`

The `collectBuckets()` logic from the old `index-builder.ts` now takes loader
thunks instead of eager values for the four lazy categories. `buildIndex()`
fills `IndexedLesson` / `IndexedStarter` / `IndexedCompletedProject` with the
static metadata only; loaders are exposed as standalone functions
(`loadLessonBody`, `loadStarter`, etc.) keyed by
`(unitSlug, chapterSlug, lessonSlug, locale)` or `starterId`.

Key behavioral change: starter `contents` is no longer materialized in the
index. Call sites that today read `index.starters[id].contents` switch to
`await content.loadStarter(id)` (returns `{ files, activeFile, language, ... }`
with files loaded from `?raw` loaders). Phase 06 migrates the call sites.

### Vite plugin update

`web/vite-plugins/lesson-size-manifest.ts` already walks Rollup output
post-build looking for `/content/units/.../body.en.mdx` chunks. With bodies now
lazy, Vite emits one chunk per body file — the plugin already handles this case;
its comment on line 13 even says "requires the lazy content glob in
packages/content". The plugin needs no code change; it starts seeing per-lesson
chunks the moment the globs flip to `eager: false`.

Extend the plugin to also emit per-lesson entries for:

- Starter file chunks (one per `?raw` import under `/content/starters/`). Match
  by path.
- Completed-project file chunks (same, under `/content/completed-projects/`).
- Any deferred chunks a body split out via `lazy()` inside `<Defer>`. These are
  harder to attribute to a specific lesson from chunk metadata alone; the plugin
  can walk `chunk.importedBindings` or trace back through `chunk.imports` to
  find the body chunk that owns them. First pass: include them in the lesson's
  total via reverse chunk-graph walk; second pass if that's unreliable: have
  authors tag deferred chunks with a `/* @owner lessonId */` comment that the
  plugin picks up.

Output grows to `/lesson-manifest.json` (rename from `/lesson-sizes.json`) with
shape:

```ts
type LessonManifest = {
  version: 1;
  units: Array<{
    slug: string;
    total: number;
    chapters: Array<{
      slug: string;
      total: number;
      lessons: Array<{
        slug: string;
        bytes: number; // body + deferred + starter + completed-project
        chunks: string[]; // URLs — passed to prefetcher/SW
      }>;
    }>;
  }>;
  total: number;
};
```

Chunking by chapter is new — the current manifest flattens chapter into
`${chapter}/${lesson}` keys. The UI from phase 05 needs real chapter
aggregation.

## Verification

- `pnpm --filter week0-web build` succeeds. `dist/client/` shows one chunk per
  `body.*.mdx` file (grep the build log for `body-`-named chunks).
- `dist/client/lesson-manifest.json` exists with per-chapter totals.
- `just dev`, navigate to a lesson. DevTools Network tab: body chunk fetched on
  route entry (not on splash page load). Starter file chunks fetch after the
  body awaits them.
- SSR for a lesson route renders the real body (view-source on a lesson URL
  shows prose, not a loading placeholder). Hydration log has no mismatch
  warnings.
- `grep -rn "from \"@week0/content/" web/ packages/ content/` shows only the
  paths phase 06 will migrate. The old subpath exports no longer exist, so any
  missed migration shows up as a build error pointing at the exact file to
  update.
