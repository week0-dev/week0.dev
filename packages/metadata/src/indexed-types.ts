import type { Component } from "solid-js";
import type {
  ChapterDef,
  CompletedProjectDef,
  LessonDef,
  QuizLessonDef,
  StarterDef,
  UnitDef,
  UnitSectionDef,
} from "./types";

type NonQuizLessonDef = Exclude<LessonDef, QuizLessonDef>;

export type IndexedLessonBase = {
  order: number;
  slug: string;
  locales: readonly string[];
};

// Lesson bodies and quiz questions are lazy — one Vite chunk per
// `body.<locale>.mdx` / `body.<locale>.tsx` file, resolved through
// `content.loadLessonBody()` / `content.loadQuizQuestions()`. The
// indexed shape therefore only carries metadata (title, kind, slug,
// locales); the materialized Body / questions used to live here but
// were dropped when the registry switched from eager to lazy globs.
export type IndexedNonQuizLesson = NonQuizLessonDef & IndexedLessonBase;

export type IndexedQuizLesson = QuizLessonDef & IndexedLessonBase;

export type IndexedLesson = IndexedNonQuizLesson | IndexedQuizLesson;
export type IndexedChapter = ChapterDef & {
  order: number;
  slug: string;
  lessons: IndexedLesson[];
};

export type IndexedUnit = Omit<UnitDef, "sections"> & {
  order: number;
  slug: string;
  locales: readonly string[];
  chapters: IndexedChapter[];
  /** Short course description, authored in a sibling `blurb.<locale>.mdx`
   * next to `unit.<locale>.ts`. Rendered on the home page and course detail
   * page. Consumers that need plain markdown (e.g. `/llms.txt`) run this
   * through `renderToMarkdown` from `@week0/markdown`. */
  Blurb: Component;
  /** Optional unit preview — rendered on the course detail page. Resolved
   * from a sibling `preview.<locale>.mdx` next to `unit.<locale>.ts`.
   * Author populates however they like (prose, snippets, screenshots). */
  Preview?: Component;
  /** Phase headers interleaved into the course detail page. Always present
   * (empty when the author didn't declare any). Sections whose
   * `beforeChapter` doesn't resolve to a chapter in this unit are dropped
   * at index time with a dev-mode warning. */
  sections: readonly UnitSectionDef[];
  /** Static aggregates, pre-computed so renderers don't re-sum per frame. */
  totals: {
    lessonCount: number;
    /** Sum of all lessons' `estMinutes`; `undefined` iff no lesson in the
     * unit carries an estimate at all. Partial coverage sums what it has. */
    estMinutes: number | undefined;
  };
};

// Starter file contents are loaded lazily via `content.loadStarter(id)`
// — the indexed shape carries only the authored metadata (id, title,
// language, activeFile). Call sites that need the raw files await the
// loader.
export type IndexedStarter = StarterDef;

export type IndexedCompletedProject = CompletedProjectDef;

export type ContentIndex = {
  units: IndexedUnit[];
  starters: Record<string, IndexedStarter>;
  completedProjects: Record<string, IndexedCompletedProject>;
};
