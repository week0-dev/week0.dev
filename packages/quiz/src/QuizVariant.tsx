import {
  For,
  Match,
  Show,
  Switch,
  createMemo,
  onMount,
  type JSX,
} from "solid-js";
import type { QuizQuestion } from "@week0/metadata/types";
import type { MonacoEditorProps } from "@week0/editor/code-editor";
import { MarkdownCopy } from "@week0/markdown/copy";
import { LessonNav, type LessonNavLink } from "@week0/editor";
import type { QuizResult } from "@week0/db";
import { MultipleChoicePane } from "./MultipleChoicePane";
import { DragReorderPane } from "./DragReorderPane";
import { CodeQuestionStub } from "./CodeQuestionStub";
import { CodeMarkdownPane } from "./CodeMarkdownPane";
import { QuizProvider, useQuiz } from "./quiz-store";

export type QuizLessonProps = {
  quizId: string;
  title: string;
  questions: readonly QuizQuestion[];
  /** Question ids answered correctly in a prior attempt. */
  mastered?: ReadonlySet<string>;
  onSubmit?: (result: QuizResult) => Promise<void> | void;
  markdownUrl?: string;
  prev?: LessonNavLink;
  next?: LessonNavLink;
  skip?: LessonNavLink;
  skipUnread?: LessonNavLink;
  /** Optional intro content (JSX, no MDX dep). */
  intro?: JSX.Element;
  monacoTheme?: () => string;
  registerThemes?: MonacoEditorProps["registerThemes"];
};

export function QuizLesson(props: QuizLessonProps) {
  return (
    <article class="mx-auto flex max-w-3xl flex-col gap-8 px-6 py-10">
      <header class="flex items-center justify-between gap-4 border-b border-app-border pb-5">
        <h1 class="text-3xl font-semibold tracking-tight">{props.title}</h1>
        <Show when={props.markdownUrl}>
          <MarkdownCopy markdownUrl={props.markdownUrl!} />
        </Show>
      </header>
      <Show when={props.intro}>
        <div class="prose max-w-none">{props.intro}</div>
      </Show>
      <Show
        when={props.questions.length > 0}
        fallback={
          <p class="rounded border border-dashed border-background-offset p-6 text-sm text-foreground-muted">
            This quiz doesn't have any questions yet. Check back later.
          </p>
        }
      >
        <QuizBody {...props} />
      </Show>
      <LessonNav
        prev={props.prev}
        next={props.next}
        skip={props.skip}
        skipUnread={props.skipUnread}
      />
    </article>
  );
}

function QuizBody(props: QuizLessonProps) {
  return (
    <QuizProvider
      quizId={props.quizId}
      questions={props.questions}
      mastered={props.mastered}
      onSubmit={props.onSubmit}
    >
      <QuizInner
        monacoTheme={props.monacoTheme}
        registerThemes={props.registerThemes}
      />
    </QuizProvider>
  );
}

function QuizInner(props: {
  monacoTheme?: () => string;
  registerThemes?: MonacoEditorProps["registerThemes"];
}) {
  const quiz = useQuiz();
  let topRef: HTMLDivElement | undefined;
  const allMastered = () => quiz.visibleQuestions().length === 0;
  const activeQuestions = createMemo(() =>
    quiz.visibleQuestions().filter((q) => !quiz.isLocked(q.id)),
  );
  const correctQuestions = createMemo(() =>
    quiz.visibleQuestions().filter((q) => quiz.isLocked(q.id)),
  );
  const hasUnlocked = () => activeQuestions().length > 0;

  const handleSubmit = async () => {
    await quiz.submit();
    topRef?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const renderQuestionPane = (question: QuizQuestion) => (
    <Switch>
      <Match when={question.kind === "multiple-choice"}>
        <MultipleChoicePane
          question={
            question as Extract<QuizQuestion, { kind: "multiple-choice" }>
          }
        />
      </Match>
      <Match when={question.kind === "drag-to-reorder"}>
        <DragReorderPane
          question={
            question as Extract<QuizQuestion, { kind: "drag-to-reorder" }>
          }
        />
      </Match>
      <Match when={question.kind === "code-unit-test"}>
        <CodeQuestionStub
          question={
            question as Extract<QuizQuestion, { kind: "code-unit-test" }>
          }
        />
      </Match>
      <Match when={question.kind === "code-markdown"}>
        <CodeMarkdownPane
          question={
            question as Extract<QuizQuestion, { kind: "code-markdown" }>
          }
          monacoTheme={props.monacoTheme}
          registerThemes={props.registerThemes}
        />
      </Match>
    </Switch>
  );

  return (
    <Show
      when={!allMastered()}
      fallback={
        <p class="rounded border border-background-offset bg-background-offset p-6 text-sm">
          You've already answered every question in this quiz correctly. Reset
          below to go through them again.
        </p>
      }
    >
      <div ref={topRef} class="flex flex-col gap-6 scroll-mt-20">
        <QuizHeader onSubmit={handleSubmit} />
        <For each={activeQuestions()}>
          {(question, index) => (
            <section class="flex flex-col gap-3 rounded border border-background-offset bg-background p-4">
              <p class="font-mono text-[10px] uppercase tracking-widest text-foreground-muted">
                Question {index() + 1} of {activeQuestions().length}
              </p>
              {renderQuestionPane(question)}
            </section>
          )}
        </For>
        <Show when={hasUnlocked()}>
          <button
            type="button"
            disabled={!quiz.canSubmit()}
            onClick={() => void handleSubmit()}
            class="self-end rounded border border-accent-primary bg-accent-primary px-4 py-2 text-sm font-medium text-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {quiz.status() === "submitted" ? "Resubmit" : "Submit"}
          </button>
        </Show>
        <Show when={correctQuestions().length > 0}>
          <section class="flex flex-col gap-3 border-t border-background-offset pt-6">
            <h2 class="font-mono text-[10px] uppercase tracking-widest text-diagnostic-success">
              Answered correctly · {correctQuestions().length}
            </h2>
            <For each={correctQuestions()}>
              {(question) => (
                <section class="flex flex-col gap-3 rounded border border-diagnostic-success bg-background-offset p-4">
                  {renderQuestionPane(question)}
                </section>
              )}
            </For>
          </section>
        </Show>
      </div>
    </Show>
  );
}

function QuizHeader(props: { onSubmit: () => Promise<void> | void }) {
  const quiz = useQuiz();
  const submitted = () => quiz.status() === "submitted";
  return (
    <Show
      when={submitted()}
      fallback={<ProgressHeader onSubmit={props.onSubmit} />}
    >
      <SubmissionSummary />
    </Show>
  );
}

function ProgressHeader(props: { onSubmit: () => Promise<void> | void }) {
  const quiz = useQuiz();
  const total = createMemo(() => quiz.visibleQuestions().length);
  const answered = createMemo(() => {
    const d = quiz.drafts();
    return quiz.visibleQuestions().filter((q) => d[q.id] !== undefined).length;
  });
  const pct = () => (total() === 0 ? 0 : (answered() / total()) * 100);

  return (
    <section class="flex flex-col gap-2 rounded border border-background-offset bg-background-offset p-3">
      <div class="flex items-center justify-between gap-3">
        <p class="text-xs font-medium tracking-wide">
          {answered()} of {total()} answered
        </p>
        <button
          type="button"
          disabled={!quiz.canSubmit()}
          onClick={() => void props.onSubmit()}
          class="rounded border border-accent-primary bg-accent-primary px-3 py-1 text-xs font-medium text-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          Submit
        </button>
      </div>
      <div class="h-1.5 w-full overflow-hidden rounded-full bg-background-offset">
        <div
          class="h-full bg-accent-primary transition-all"
          style={{ width: `${pct()}%` }}
        />
      </div>
    </section>
  );
}

function SubmissionSummary() {
  const quiz = useQuiz();
  const correct = createMemo(
    () => quiz.results().filter((a) => a.correct).length,
  );
  const total = createMemo(() => quiz.results().length);
  const incorrect = () => total() - correct();
  const perfect = () => total() > 0 && correct() === total();

  // Pull focus to the summary when it mounts so screen reader users land
  // on the results instead of staying on the (now-hidden) submit button.
  let sectionRef: HTMLElement | undefined;
  onMount(() => sectionRef?.focus());

  return (
    <section
      ref={sectionRef}
      tabindex={-1}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      class={`flex flex-col gap-3 rounded border p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary ${
        perfect()
          ? "border-diagnostic-success bg-background-offset"
          : "border-background-offset bg-background-offset"
      }`}
    >
      <div class="flex items-baseline justify-between gap-3">
        <h3 class="text-sm font-semibold tracking-wide">
          {perfect() ? "All correct." : "Results"}
        </h3>
        <button
          type="button"
          onClick={() => quiz.reset()}
          class="rounded border border-background-offset px-3 py-1 text-xs font-medium hover:bg-background-offset focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
        >
          Retake
        </button>
      </div>
      <p class="flex items-baseline gap-4 font-mono text-sm">
        <span class="text-diagnostic-success">
          <span class="text-lg font-semibold">{correct()}</span> correct
        </span>
        <span aria-hidden="true" class="text-foreground-subtle">
          ·
        </span>
        <span
          class={
            incorrect() === 0
              ? "text-foreground-subtle"
              : "text-diagnostic-error"
          }
        >
          <span class="text-lg font-semibold">{incorrect()}</span> incorrect
        </span>
        <span class="text-foreground-subtle">of {total()}</span>
      </p>
    </section>
  );
}
