import type { BundleKind } from "@week0/kv/keys";
import { bundlesForKind } from "./bundle-deps";
import { CompletionContext } from "./completion";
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
import { LessonLinkContext } from "./lesson-link";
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
import type { LessonDef } from "./types";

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
    findLesson,
    iterLessons,
    findAdjacentLessons,
    findNextMatchingLesson,
    loadLessonBody: opts.registry.loadLessonBody,
    loadQuizQuestions: opts.registry.loadQuizQuestions,
    loadStarter: opts.registry.loadStarter,
    loadCompletedProject: opts.registry.loadCompletedProject,
    lessonBundles: (lesson: LessonDef): readonly BundleKind[] =>
      lesson.bundles ?? bundlesForKind(lesson.kind),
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
