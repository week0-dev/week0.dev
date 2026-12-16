import type { Component, JSX } from "solid-js";

export type LessonKind =
  | "reading"
  | "code"
  | "console"
  | "practice"
  | "sim"
  | "quiz"
  | "wire"
  | "simulate";

export type LessonImportance = "essential" | "useful" | "niche";

export type LessonStatus = "todo" | "in-progress" | "done" | "placement-passed";

export type LessonDifficulty = 1 | 2 | 3 | 4 | 5;

type LessonBase = {
  id: string;
  title: string;
  estMinutes?: number;
  difficulty: LessonDifficulty;
  importance: LessonImportance;
  /** One short, author-written sentence describing what this lesson teaches.
   * Surfaced in /llms.txt and inlined into tutor prompt bundles as part of
   * the course index. Optional: author fills in as time allows. */
  conceptSummary?: string;
  status?: LessonStatus;
  /** UX-only: ms epoch when the signed-in user first visited this lesson.
   * Set by `applyStatuses` at render time, not authored content. */
  startedAt?: number;
  /** UX-only: ms epoch when the signed-in user first finished this lesson. */
  finishedAt?: number;
};

export type ReadingLessonDef = LessonBase & {
  kind: "reading";
  recording?: string;
};

export type CodeLessonDef = LessonBase & {
  kind: "code";
  starter: string;
  /** Shared project binding key. When set, every lesson with the same
   * `project` value resolves to the same persisted project row for a
   * given user. When unset, the lesson binds to its own slug. */
  project?: string;
  recording?: string;
  language?: string;
  /** Snippets attached to this lesson. Import from `content/snippets/*`. */
  snippets?: readonly SnippetDef[];
  /** When true, mounts the full file-tree panel (rename / create /
   *  delete) with a show/hide toggle in the editor header. */
  showFileTree?: boolean;
  /** Decides what counts as "finished" for this code lesson. Default is
   * `{ kind: "finish" }` — run once + scroll through the article. */
  completionCondition?: CodeCompletionCondition;
  /** FQCNs the lesson anticipates the student to use. Narrows Monaco's
   *  completion dropdown to these + `java.lang.*` + classes the student
   *  already imports in the active file. Picking one from the dropdown
   *  auto-inserts the matching `import …;` at the top of the file.
   *  Authors compose this from shared constants in
   *  `content/lib/anticipatedImports.ts`. */
  anticipatedImports?: readonly string[];
};

export type ConsoleLessonDef = Omit<CodeLessonDef, "kind"> & {
  kind: "console";
};

export type PracticeLessonDef = Omit<CodeLessonDef, "kind"> & {
  kind: "practice";
};

/** Discriminated union so we can add richer completion kinds later
 * without a breaking rename. */
export type CodeCompletionCondition = { kind: "finish" } | { kind: "tests" };

export type SnippetLanguage = "java" | "markdown";

export type SnippetDef = {
  title: string;
  description?: string;
  language?: SnippetLanguage;
  body: readonly string[];
  /** Folder label the snippet is bucketed under in the SnippetsPane.
   *  Snippets without a group fall into an "Other" bucket. */
  group?: string;
};

export type SimLessonDef = LessonBase & {
  kind: "sim";
  starter: string;
  /** See `CodeLessonDef.project`. */
  project?: string;
  simulator?: string;
  recording?: string;
};

// Quiz meta lives in meta.<locale>.ts; the questions array lives in the
// sibling body.<locale>.tsx (default-exported). The index-builder joins
// them, so the runtime shape always carries `questions`. Meta files
// authored on their own don't declare it, so the field is optional at
// the type level; `IndexedQuizLesson` narrows it to required.
export type QuizLessonDef = LessonBase & {
  kind: "quiz";
  questions?: readonly QuizQuestion[];
};

export type WireLessonDef = LessonBase & {
  kind: "wire";
  starter: string;
  /** See `CodeLessonDef.project`. */
  project?: string;
};

export type SimulateLessonDef = LessonBase & {
  kind: "simulate";
  starter: string;
  /** See `CodeLessonDef.project`. */
  project?: string;
  simulator?: string;
  recording?: string;
};

export type LessonDef =
  | ReadingLessonDef
  | CodeLessonDef
  | ConsoleLessonDef
  | PracticeLessonDef
  | SimLessonDef
  | QuizLessonDef
  | WireLessonDef
  | SimulateLessonDef;

export type ChapterDef = {
  id: string;
  title: string;
  description: string;
  /** Optional callout shown via an info icon on the index page. Use for
   * context the learner needs *before* starting the chapter (e.g. a
   * disclaimer that the material isn't FIRST-specific). */
  additionalInfo?: string;
};

/** Tint role for a section header. Maps to a palette role; names mirror
 * `styles.css` so there's no ambiguity about "which blue". */
export type SectionTint = "primary" | "danger" | "success" | "info" | "warning";

export type UnitSectionDef = {
  /** Chapter slug (= ChapterDef.id, e.g. "hello-java") this section
   * renders immediately above. */
  beforeChapter: string;
  /** Section header text. Supports minimal inline markdown:
   * `**bold**`, `*italic*`, and `` `code` ``. Flat, non-nested. */
  title: string;
  /** Optional short paragraph shown beneath the title. Same inline
   * markdown subset as `title`. */
  description?: string;
  /** Palette role used to tint the title + accent rule. */
  tint?: SectionTint;
  /** Optional Solid Component rendered beneath the title. Enables
   * layout freedom beyond what inline markdown offers; using it
   * requires the unit's `unit.<locale>.ts` to be renamed `.tsx`. */
  body?: Component;
};

export type UnitDef = {
  id: string;
  title: string;
  /** One-sentence plain-text description. Powers SEO-adjacent surfaces
   * that need a sync string: `<meta name="description">`, OG card body,
   * JSON-LD `description`, future social link previews. The rich blurb
   * (`blurb.<locale>.mdx`) is for the website and will grow to carry
   * images and interactives; `textDescription` stays as a plain string
   * so it's safe to drop into a PNG or a crawler-facing tag. ~1 sentence,
   * ideally under 160 chars. */
  textDescription: string;
  /** Named phase headers interleaved into the course detail page,
   * anchored to a specific chapter by slug. */
  sections?: readonly UnitSectionDef[];
  /** When true, the unit is omitted from the landing page's unit grid.
   * It still has a canonical URL and still appears in `/llms.txt` with a
   * contributor-only steering note prepended. Use for meta/contributor
   * material (authoring guides, internal tooling notes) that shouldn't
   * be presented to a student browsing the course. */
  hidden?: boolean;
};

export type StarterDef = {
  id: string;
  title: string;
  language: string;
  activeFile: string;
  files: readonly string[];
};

export type CompletedProjectDef = {
  id: string;
  title: string;
  blurb: string;
  language: string;
  activeFile: string;
  files: readonly string[];
};

export type SimulatorInput = {
  name: string;
  type: string;
  range?: readonly [number, number];
};

export type SimulatorOutput = {
  name: string;
  type: string;
};

export type SimulatorDef = {
  id: string;
  title: string;
  description: string;
  inputs: readonly SimulatorInput[];
  outputs: readonly SimulatorOutput[];
  notes?: string;
};

export type MultipleChoiceQuestion = {
  id: string;
  kind: "multiple-choice";
  prompt: JSX.Element;
  choices: readonly JSX.Element[];
  answer: number;
  /** Shown to the learner after an incorrect attempt; they can then retry. */
  hint?: JSX.Element;
};

export type DragReorderQuestion = {
  id: string;
  kind: "drag-to-reorder";
  prompt: JSX.Element;
  items: readonly JSX.Element[];
  /** Shown to the learner after an incorrect attempt; they can then retry. */
  hint?: JSX.Element;
};

export type CodeUnitTestQuestion = {
  id: string;
  kind: "code-unit-test";
  prompt: JSX.Element;
  // TODO: test spec — JUnit source, stdin/stdout cases, or assertion fn.
};

export type CodeMarkdownQuestion = {
  id: string;
  kind: "code-markdown";
  prompt: JSX.Element;
  test: (content: string) => unknown;
};

export type QuizQuestion =
  | MultipleChoiceQuestion
  | DragReorderQuestion
  | CodeUnitTestQuestion
  | CodeMarkdownQuestion;
