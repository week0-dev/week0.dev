import type { Component } from "solid-js";
import { createContent } from "@week0/metadata/content-namespace";
import { createContentRegistry } from "@week0/metadata/registry";
import type {
  ChapterDef,
  CompletedProjectDef,
  LessonDef,
  QuizQuestion,
  StarterDef,
  UnitDef,
} from "@week0/metadata/types";

// Base locale used to construct the registry. Paraglide's `baseLocale`
// is `"en"` project-wide, but we don't want to import `~/paraglide/runtime`
// from `/content/` (circular). The `VITE_BASE_LOCALE` var defaults to
// `"en"` and is unset in practice.
const envBaseLocale =
  typeof import.meta.env !== "undefined"
    ? ((import.meta.env.VITE_BASE_LOCALE as string | undefined) ?? "en")
    : "en";
export const BASE_LOCALE = envBaseLocale;

// Eager — metadata always ships with the bundle. The content index must
// be synchronously enumerable for routing, sitemaps, OG previews, and
// nav rendering.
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
  baseLocale: BASE_LOCALE,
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

export const content = createContent({ registry, baseLocale: BASE_LOCALE });
export type Content = typeof content;

// Pass-through runtime exports so legacy consumers of `@week0/content`
// (bare import, pre-Wave-6) keep resolving the tree helpers, site
// constants, and define helpers directly. Wave 6 migrates every call site
// to the `content.*` namespace and deletes these re-exports.
export {
  findLesson,
  iterLessons,
  findAdjacentLessons,
  findNextMatchingLesson,
} from "@week0/metadata/tree";
export {
  SITE_NAME,
  SITE_TAGLINE,
  SITE_DESCRIPTION,
  SITE_LOGO_PATH,
  DISCORD_URL,
  GITHUB_URL,
} from "@week0/metadata/site";
export {
  defineChapter,
  defineCompletedProject,
  defineLesson,
  defineQuestion,
  defineSimulator,
  defineSnippet,
  defineStarter,
  defineUnit,
} from "@week0/metadata/define";
export {
  definePlacementEntry,
  definePlacementTest,
} from "@week0/metadata/placement";
export { createContentRegistry } from "@week0/metadata/registry";

// Pass-through types so `import type { … } from "@week0/content"` works.
export type { LessonLocation } from "@week0/metadata/tree";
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
} from "@week0/metadata/types";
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
} from "@week0/metadata/indexed-types";
export type {
  LoadedStarter,
  LoadedCompletedProject,
} from "@week0/metadata/registry";
export type {
  LessonLinkResolver,
  ResolvedLessonLink,
} from "@week0/metadata/lesson-link";
export type { CompletionCtx } from "@week0/metadata/completion";
export type {
  PlacementQuestionEntry,
  PlacementTestDef,
} from "@week0/metadata/placement";
export type { LessonId } from "@week0/metadata/ids";
export type { LessonAssets } from "@week0/metadata/content-namespace";
