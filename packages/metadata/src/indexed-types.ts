import type { Component } from "solid-js";
import type {
  ChapterDef,
  CompletedProjectDef,
  LessonDef,
  QuizLessonDef,
  QuizQuestion,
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

// Everything is eagerly loaded. We tried per-lesson code splitting for
// bodies via dynamic imports, but a dynamic-imported Component (or JSX
// question array) is not serializable through Solid's hydration script,
// so SSR would render the real body while the client first paint fell
// back to a loading state → hydration mismatch. All lesson bodies
// across both current units weigh ~12 KB combined, so eager shipping
// is cheap; the real code-split-worth deps (Monaco, compiler wasm,
// R2 bundles) already split on their own.
export type IndexedNonQuizLesson = NonQuizLessonDef &
  IndexedLessonBase & { Body: Component };

export type IndexedQuizLesson = QuizLessonDef &
  IndexedLessonBase & { questions: readonly QuizQuestion[] };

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

export type IndexedStarter = StarterDef & {
  /** path (basename) → raw file content, loaded via ?raw at build time. */
  contents: Record<string, string>;
};

export type IndexedCompletedProject = CompletedProjectDef & {
  /** path (basename) → raw file content, loaded via ?raw at build time. */
  contents: Record<string, string>;
};

export type ContentIndex = {
  units: IndexedUnit[];
  starters: Record<string, IndexedStarter>;
  completedProjects: Record<string, IndexedCompletedProject>;
};
