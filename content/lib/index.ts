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

// TODO: kennan here lets refactor out localization this is stupid
// the whole locale system needs a refactor and should be much clearer
// arguably we shouldn't eager load other languages metadata, and currently that's
// all tied together, even though createContent only pulls the current locale from
// the full glob registry

// Base locale used to construct the registry. Paraglide's `baseLocale`
// is `"en"` project-wide, but we don't want to import `~/paraglide/runtime`
// from `/content/` (circular). The `VITE_BASE_LOCALE` var defaults to
// `"en"` and is unset in practice.
const envBaseLocale =
  typeof import.meta.env !== "undefined"
    ? ((import.meta.env.VITE_BASE_LOCALE as string | undefined) ?? "en")
    : "en";
export const BASE_LOCALE = envBaseLocale;

const unitModules = import.meta.glob<UnitDef>("../units/*/unit.*.ts", {
  eager: true,
  import: "default",
});
const unitBlurbs = import.meta.glob<Component>("../units/*/blurb.*.mdx", {
  eager: true,
  import: "default",
});
// TODO: can we make unit previews lazy? minor space saving once previews might have multiple pictures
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

// these are importing meta, small bundle, not full starter and completed code, see loaders below
const starterModules = import.meta.glob<StarterDef>(
  "../starters/*/*/starter.ts",
  { eager: true, import: "default" },
);
const completedProjectModules = import.meta.glob<CompletedProjectDef>(
  "../completed-projects/*/*/project.ts",
  { eager: true, import: "default" },
);

const lessonBodyLoaders = import.meta.glob<Component>(
  "../units/*/*/*/body.*.mdx",
  { import: "default" },
);
const quizQuestionsLoaders = import.meta.glob<readonly QuizQuestion[]>(
  "../units/*/*/*/body.*.tsx",
  { import: "default" },
);

// these are the actual starter file and completed project loaders
const starterFileLoaders = import.meta.glob<string>(
  "../starters/*/*/*.{java,md,json,txt}",
  { query: "?raw", import: "default" },
);
const completedProjectFileLoaders = import.meta.glob<string>(
  "../completed-projects/*/*/*.{java,md,json,txt}",
  { query: "?raw", import: "default" },
);

const staticPageLoaders = import.meta.glob<Component>(
  "../{faq,privacy_policy,terms_of_service}/body.*.mdx",
  { import: "default" },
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
    staticPageLoaders,
  },
});

export const content = createContent({ registry, baseLocale: BASE_LOCALE });
export type Content = typeof content;

// TODO: claude thinks this makes sense, i'm not quite sure where we import this stuff but i'm
// guessing it's refactorable, i hate reexports
//
// There is an argument it makes sense here bc writing a import from metadata does seem weird,
// makes me wonder if we can call into the registry for registration? makes sense conceptually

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
