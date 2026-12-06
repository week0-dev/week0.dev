import { For, Show, type JSX } from "solid-js";
import { LessonLink } from "../LessonLink/LessonLink";

export type PlacementCoveredLesson = {
  href: string;
  unitTitle: string;
  chapterTitle: string;
  lessonTitle: string;
};

export type PlacementQuestionCardProps = {
  /** 1-based index to show to the learner ("Question 2 of 5"). */
  index: number;
  total: number;
  coveredLessons: readonly PlacementCoveredLesson[];
  /** The question renderer (multiple-choice pane, drag-reorder, etc.). */
  children: JSX.Element;
  /** Actions row (Skip / Submit / Next) rendered below the question. */
  actions: JSX.Element;
  /** Optional feedback line shown between the question and the actions. */
  feedback?: JSX.Element;
};

/**
 * Full-screen card for a single placement question. Shows what lessons a
 * correct answer will mark placement-passed so the learner can decide
 * whether it's worth answering vs. skipping.
 */
export function PlacementQuestionCard(props: PlacementQuestionCardProps) {
  return (
    <div class="flex min-h-screen flex-col bg-background">
      <header class="border-b border-background-offset/60 px-6 py-4">
        <div class="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <p class="font-mono text-xs uppercase tracking-widest text-foreground-subtle">
            Question {props.index} of {props.total}
          </p>
          <ProgressDots index={props.index} total={props.total} />
        </div>
      </header>
      <main class="flex-1 overflow-y-auto px-6 py-10">
        <div class="mx-auto flex max-w-3xl flex-col gap-8">
          <section class="rounded-lg border border-background-offset/60 bg-background-offset/20 p-6 shadow-sm">
            {props.children}
            <Show when={props.feedback}>
              <div class="mt-4">{props.feedback}</div>
            </Show>
          </section>
          <section class="rounded-lg border border-dashed border-background-offset/60 p-5">
            <h2 class="font-mono text-[11px] uppercase tracking-widest text-foreground-subtle">
              Covers these lessons
            </h2>
            <Show
              when={props.coveredLessons.length > 0}
              fallback={
                <p class="mt-2 text-sm text-foreground-muted">
                  This question doesn't cover any specific lessons.
                </p>
              }
            >
              <ul class="mt-3 flex flex-wrap gap-2">
                <For each={props.coveredLessons}>
                  {(lesson) => (
                    <li>
                      <LessonLink
                        href={lesson.href}
                        unitTitle={lesson.unitTitle}
                        chapterTitle={lesson.chapterTitle}
                        lessonTitle={lesson.lessonTitle}
                      />
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </section>
        </div>
      </main>
      <footer class="border-t border-background-offset/60 bg-background-offset/10 px-6 py-4">
        <div class="mx-auto flex max-w-3xl items-center justify-end gap-3">
          {props.actions}
        </div>
      </footer>
    </div>
  );
}

function ProgressDots(props: { index: number; total: number }) {
  return (
    <ol class="flex gap-1.5" aria-hidden="true">
      <For each={Array.from({ length: props.total })}>
        {(_, i) => (
          <li
            class={
              i() + 1 <= props.index
                ? "h-1.5 w-6 rounded-full bg-accent-primary"
                : "h-1.5 w-6 rounded-full bg-background-offset"
            }
          />
        )}
      </For>
    </ol>
  );
}
