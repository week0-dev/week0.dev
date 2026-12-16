import type { BundleKind } from "@week0/kv/keys";
import { bundlesForKind } from "./bundle-deps";
import { CompletionContext, useCompletion } from "./completion";
import { Defer } from "./defer";
import {
  defineChapter,
  defineCompletedProject,
  defineLesson,
  defineQuestion,
  defineSimulator,
  defineSnippet,
  defineStarter,
  defineUnit,
} from "./define";
import { LessonLinkContext, useLessonLinkResolver } from "./lesson-link";
import {
  definePlacementEntry,
  definePlacementTest,
  type PlacementTestDef,
} from "./placement";
import { getPlacementTest, listPlacementTests } from "./placement-registry";
import type { createContentRegistry } from "./registry";
import {
  findAdjacentLessons,
  findLesson,
  findNextMatchingLesson,
  iterLessons,
} from "./tree";
import {
  SITE_DESCRIPTION,
  SITE_LOGO_PATH,
  SITE_NAME,
  SITE_TAGLINE,
  DISCORD_URL,
  GITHUB_URL,
} from "./site";
import { CoordinateGrid } from "./components/CoordinateGrid/CoordinateGrid";
import { Figure } from "./components/Figure/Figure";
import { InlineMarkdown } from "./components/InlineMarkdown/InlineMarkdown";
import { LessonLink } from "./components/LessonLink/LessonLink";
import { MarkCompletion } from "./components/MarkCompletion/MarkCompletion";
import { PlacementQuestion } from "./components/PlacementQuestion/PlacementQuestion";
import { YouTube } from "./components/YouTube/YouTube";
import type {
  ContentIndex,
  IndexedChapter,
  IndexedLesson,
  IndexedUnit,
} from "./indexed-types";
import type { LessonLocation } from "./tree";
import type { LessonDef } from "./types";

/**
 * Shape of the per-lesson descriptor consumers use to prefetch everything
 * needed to render a lesson offline. Populated by `content.lessonAssets()`
 * from the Vite-plugin-emitted `/lesson-manifest.json` plus the lesson's
 * bundle dependencies (via `bundlesForKind`) and its optional recording id.
 */
export type LessonAssets = {
  lessonId: string;
  locale: string;
  bodyChunkUrl: string;
  deferredChunkUrls: readonly string[];
  starterChunkUrls: readonly string[];
  assetUrls: readonly string[];
  bundles: readonly BundleKind[];
  recordingId?: string;
};

// The Vite plugin (web/vite-plugins/lesson-manifest.ts) emits a manifest
// shaped like this at `/lesson-manifest.json`. The plugin is the source
// of truth for this shape; we re-declare it here (loosely) so the
// metadata package doesn't have to depend on web/.
// Exported so consumers (e.g. the OfflineModal) that need per-lesson
// byte counts can traverse the manifest directly without re-deriving
// the shape.
export type ManifestLesson = {
  slug: string;
  bytes: number;
  chunks: readonly string[];
};
export type ManifestChapter = {
  slug: string;
  total: number;
  lessons: readonly ManifestLesson[];
};
export type ManifestUnit = {
  slug: string;
  total: number;
  chapters: readonly ManifestChapter[];
};
export type RawLessonManifest = {
  version?: 1;
  units: readonly ManifestUnit[];
  total: number;
};

const EMPTY_MANIFEST: RawLessonManifest = { version: 1, units: [], total: 0 };

// Module-scoped singleton — the manifest is immutable per build, so one
// fetch per page lifetime is enough. In dev the manifest is absent
// (the Vite plugin only runs in `apply: "build"`) so the promise
// resolves to `EMPTY_MANIFEST` and `lessonAssets()` returns the
// graceful fallback (bundles + recording id only).
let manifestPromise: Promise<RawLessonManifest> | null = null;

function loadManifest(): Promise<RawLessonManifest> {
  if (manifestPromise) return manifestPromise;
  if (typeof fetch === "undefined") {
    manifestPromise = Promise.resolve(EMPTY_MANIFEST);
    return manifestPromise;
  }
  manifestPromise = fetch("/lesson-manifest.json", {
    credentials: "same-origin",
  })
    .then((r) =>
      r.ok
        ? (r.json() as Promise<RawLessonManifest>).catch(() => EMPTY_MANIFEST)
        : EMPTY_MANIFEST,
    )
    .catch(() => EMPTY_MANIFEST);
  return manifestPromise;
}

function findInManifest(
  manifest: RawLessonManifest,
  unitSlug: string,
  chapterSlug: string,
  lessonSlug: string,
): ManifestLesson | undefined {
  const unit = manifest.units.find((u) => u.slug === unitSlug);
  if (!unit) return undefined;
  const chapter = unit.chapters.find((c) => c.slug === chapterSlug);
  if (!chapter) return undefined;
  return chapter.lessons.find((l) => l.slug === lessonSlug);
}

type LessonTriple = {
  unitSlug: string;
  chapterSlug: string;
  lessonSlug: string;
};

function parseLessonId(id: string): LessonTriple | undefined {
  const parts = id.split("/");
  if (parts.length !== 3) return undefined;
  return {
    unitSlug: parts[0]!,
    chapterSlug: parts[1]!,
    lessonSlug: parts[2]!,
  };
}

function buildAssets(
  lesson: Pick<IndexedLesson, "id" | "kind" | "bundles"> & {
    recording?: string;
  },
  triple: LessonTriple,
  locale: string,
  manifest: RawLessonManifest,
): LessonAssets {
  const entry = findInManifest(
    manifest,
    triple.unitSlug,
    triple.chapterSlug,
    triple.lessonSlug,
  );
  // Body chunk URL comes from the first entry in the manifest chunk list
  // (if present). The remaining entries are attributed-deferred chunks:
  // dynamic imports reachable from the body. The plugin doesn't yet
  // break these out explicitly — deferred, starter, and asset URLs will
  // fill in as the plugin surface grows; until then, `chunks[0]` is the
  // body and the rest are deferred. starterChunkUrls + assetUrls are
  // left empty in this wave.
  const chunks = entry?.chunks ?? [];
  const bodyChunkUrl = chunks[0] ? toAbsolute(chunks[0]) : "";
  const deferredChunkUrls = chunks.slice(1).map(toAbsolute);
  return {
    lessonId: lesson.id,
    locale,
    bodyChunkUrl,
    deferredChunkUrls,
    starterChunkUrls: [],
    assetUrls: [],
    bundles: lesson.bundles ?? bundlesForKind(lesson.kind),
    recordingId: lesson.recording,
  };
}

function toAbsolute(chunk: string): string {
  // Vite emits chunk file names relative to the dist/client root; the
  // runtime serves them under `/`. Prepend a slash if missing so the
  // URL is a well-formed same-origin absolute path.
  return chunk.startsWith("/") ? chunk : `/${chunk}`;
}

/**
 * Factory that assembles the `content.*` namespace consumers will import
 * from `@week0/content` once phase 02 wires it in. Takes a registry built
 * from `createContentRegistry()` + a base locale and returns a frozen
 * surface — site constants, index access, define helpers, components,
 * contexts, and the async `load*` helpers.
 */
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
    index: {
      get: (locale: string) => opts.registry.getContentIndex(locale),
    },
    // Explicit ContentIndex-typed wrappers so consumers never see the
    // generic `LessonLike` constraint leak out of inference. TS7's
    // generic preservation through property access on inferred object
    // types was too eager to pick the widest constraint; these
    // concrete signatures keep IndexedLesson/IndexedChapter/IndexedUnit
    // flowing at every call site.
    findLesson: (
      index: ContentIndex,
      unitSlug: string,
      chapterSlug: string,
      lessonSlug: string,
    ): LessonLocation<IndexedUnit, IndexedChapter, IndexedLesson> | undefined =>
      findLesson(index, unitSlug, chapterSlug, lessonSlug),
    iterLessons: (
      index: ContentIndex,
    ): Generator<LessonLocation<IndexedUnit, IndexedChapter, IndexedLesson>> =>
      iterLessons(index),
    findAdjacentLessons: (
      index: ContentIndex,
      unitSlug: string,
      chapterSlug: string,
      lessonSlug: string,
    ): {
      prev?: LessonLocation<IndexedUnit, IndexedChapter, IndexedLesson>;
      next?: LessonLocation<IndexedUnit, IndexedChapter, IndexedLesson>;
    } => findAdjacentLessons(index, unitSlug, chapterSlug, lessonSlug),
    findNextMatchingLesson: (
      index: ContentIndex,
      unitSlug: string,
      chapterSlug: string,
      lessonSlug: string,
      predicate: (lesson: IndexedLesson) => boolean,
    ): LessonLocation<IndexedUnit, IndexedChapter, IndexedLesson> | undefined =>
      findNextMatchingLesson(
        index,
        unitSlug,
        chapterSlug,
        lessonSlug,
        predicate,
      ),
    /**
     * Load the Vite-plugin-emitted lesson manifest
     * (`/lesson-manifest.json`). Returns an empty manifest in dev and
     * on SSR — the plugin only runs in `apply: "build"`. Consumers that
     * need per-lesson byte counts (e.g. the OfflineModal tree) traverse
     * the returned shape directly; `lessonAssets`/`chapterAssets`/
     * `unitAssets` share the same underlying fetch so there's no double
     * network trip.
     */
    loadLessonManifest: (): Promise<RawLessonManifest> => loadManifest(),
    loadLessonBody: opts.registry.loadLessonBody,
    loadQuizQuestions: opts.registry.loadQuizQuestions,
    loadStarter: opts.registry.loadStarter,
    loadCompletedProject: opts.registry.loadCompletedProject,
    loadStaticPage: opts.registry.loadStaticPage,
    hooks: {
      useCompletion,
      useLessonLinkResolver,
    },
    lessonBundles: (lesson: LessonDef): readonly BundleKind[] =>
      lesson.bundles ?? bundlesForKind(lesson.kind),
    /**
     * Resolve a lesson's full asset descriptor for prefetch. In dev
     * (manifest absent) returns a graceful fallback carrying only the
     * bundles + recording id — the SW's default strategies handle body
     * chunks fine in dev.
     */
    lessonAssets: async (
      lesson: IndexedLesson,
      locale: string,
    ): Promise<LessonAssets> => {
      const triple = parseLessonId(lesson.id);
      if (!triple) {
        return {
          lessonId: lesson.id,
          locale,
          bodyChunkUrl: "",
          deferredChunkUrls: [],
          starterChunkUrls: [],
          assetUrls: [],
          bundles: lesson.bundles ?? bundlesForKind(lesson.kind),
          recordingId: (lesson as { recording?: string }).recording,
        };
      }
      const manifest = await loadManifest();
      return buildAssets(
        {
          id: lesson.id,
          kind: lesson.kind,
          bundles: lesson.bundles,
          recording: (lesson as { recording?: string }).recording,
        },
        triple,
        locale,
        manifest,
      );
    },
    /**
     * Resolve every lesson in a chapter. Returns an empty array if the
     * chapter isn't in the index for `locale`.
     */
    chapterAssets: async (
      unitSlug: string,
      chapterSlug: string,
      locale: string,
    ): Promise<readonly LessonAssets[]> => {
      const index = opts.registry.getContentIndex(locale);
      const unit = index.units.find((u) => u.slug === unitSlug);
      const chapter = unit?.chapters.find((c) => c.slug === chapterSlug);
      if (!unit || !chapter) return [];
      const manifest = await loadManifest();
      return chapter.lessons.map((lesson) =>
        buildAssets(
          {
            id: lesson.id,
            kind: lesson.kind,
            bundles: lesson.bundles,
            recording: (lesson as { recording?: string }).recording,
          },
          {
            unitSlug: unit.slug,
            chapterSlug: chapter.slug,
            lessonSlug: lesson.slug,
          },
          locale,
          manifest,
        ),
      );
    },
    /**
     * Resolve every lesson in a unit. Returns an empty array if the
     * unit isn't in the index for `locale`.
     */
    unitAssets: async (
      unitSlug: string,
      locale: string,
    ): Promise<readonly LessonAssets[]> => {
      const index = opts.registry.getContentIndex(locale);
      const unit = index.units.find((u) => u.slug === unitSlug);
      if (!unit) return [];
      const manifest = await loadManifest();
      const out: LessonAssets[] = [];
      for (const chapter of unit.chapters) {
        for (const lesson of chapter.lessons) {
          out.push(
            buildAssets(
              {
                id: lesson.id,
                kind: lesson.kind,
                bundles: lesson.bundles,
                recording: (lesson as { recording?: string }).recording,
              },
              {
                unitSlug: unit.slug,
                chapterSlug: chapter.slug,
                lessonSlug: lesson.slug,
              },
              locale,
              manifest,
            ),
          );
        }
      }
      return out;
    },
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
    placement: {
      get: getPlacementTest,
      list: listPlacementTests,
    },
  };
}

export type Content = ReturnType<typeof createContent>;

// Type-level re-exports so consumers of `@week0/content` keep working
// after phase 06 flips their imports to the namespace form.
export type { PlacementTestDef };
export type { BundleKind } from "@week0/kv/keys";
export type {
  ChapterDef,
  CodeCompletionCondition,
  CodeLessonDef,
  CodeMarkdownQuestion,
  CodeUnitTestQuestion,
  CompletedProjectDef,
  ConsoleLessonDef,
  DragReorderQuestion,
  LessonDef,
  LessonDifficulty,
  LessonImportance,
  LessonKind,
  LessonStatus,
  MultipleChoiceQuestion,
  PracticeLessonDef,
  QuizLessonDef,
  QuizQuestion,
  ReadingLessonDef,
  SectionTint,
  SimLessonDef,
  SimulateLessonDef,
  SimulatorDef,
  SimulatorInput,
  SimulatorOutput,
  SnippetDef,
  SnippetLanguage,
  StarterDef,
  UnitDef,
  UnitSectionDef,
  WireLessonDef,
} from "./types";
export type {
  ContentIndex,
  IndexedChapter,
  IndexedCompletedProject,
  IndexedLesson,
  IndexedLessonBase,
  IndexedNonQuizLesson,
  IndexedQuizLesson,
  IndexedStarter,
  IndexedUnit,
} from "./indexed-types";
export type { LessonLinkResolver, ResolvedLessonLink } from "./lesson-link";
export type { CompletionCtx } from "./completion";
export type { PlacementQuestionEntry } from "./placement";
export type { LessonId } from "./lesson-ids.generated";
export type { LoadedStarter, LoadedCompletedProject } from "./registry";
// Re-export manifest shapes alongside the rest of the content surface.
// (They're also declared inline above and exported from this module;
// these entries make the shapes reachable via the public
// `@week0/content` subpath without a deep import.)
