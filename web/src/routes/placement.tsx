import { createFileRoute, Link, useRouter } from "@tanstack/solid-router";
import { For, Match, Show, Switch, createMemo, createSignal } from "solid-js";
import {
  closestCenter,
  createDraggable,
  createDroppable,
  DragDropProvider,
  DragDropSensors,
  type DragEvent as DndDragEvent,
} from "@thisbeyond/solid-dnd";
import * as v from "valibot";
import {
  content,
  type CodeMarkdownQuestion,
  type DragReorderQuestion,
  type LessonId,
  type LessonLinkResolver,
  type MultipleChoiceQuestion,
  type PlacementQuestionEntry,
  type PlacementTestDef,
  type QuizQuestion,
} from "@week0/content";
import { LessonLink } from "@week0/ui";
import { TopBar } from "~/components/TopBar/TopBar";
import {
  loadPlacementState,
  submitPlacementAttempt,
  type LoadPlacementStateResponse,
  type SubmitPlacementResponse,
} from "~/server/handlers/user/placement";
import { LOCALES } from "@week0/i18n";
import { useLocale } from "@week0/i18n/hooks";
import { reqLocale } from "@week0/i18n/server";
import { logger } from "@week0/logging";
import { pageHead } from "~/lib/head/page-head";
import { currentOrigin } from "~/lib/head/current-origin";
import { webPageJsonLd } from "@week0/jsonld";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;
const PlacementQuestion = content.components.PlacementQuestion;
const LessonLinkContext = content.contexts.LessonLink;

const log = logger.child({ scope: "placement-route" });

// Only one placement test exists today; hardcode until there's a picker.
const DEFAULT_TEST_ID = "java-basics";

const SearchSchema = v.object({});

export const Route = createFileRoute("/placement")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  head: () => {
    const title = `Placement - ${SITE_NAME}`;
    const description = `Take the placement test to skip straight to where you actually need to learn on ${SITE_NAME}.`;
    return pageHead({
      path: "/placement",
      locales: LOCALES,
      title,
      description,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: title,
      jsonld: webPageJsonLd({
        origin: currentOrigin(),
        locale: reqLocale(),
        path: "/placement",
        name: title,
        description,
      }),
    });
  },
  loader: async (): Promise<{
    testId: string;
    state: LoadPlacementStateResponse;
  }> => {
    const testId = DEFAULT_TEST_ID;
    try {
      const state = await loadPlacementState({
        data: { placementTestId: testId },
      });
      return { testId, state };
    } catch {
      return {
        testId,
        state: { passedLessonIds: [], attempts: [] },
      };
    }
  },
  component: PlacementPage,
});

function PlacementPage() {
  const router = useRouter();
  const loaderData = Route.useLoaderData();
  const locale = useLocale();

  const test = createMemo((): PlacementTestDef | undefined =>
    content.placement.get(loaderData().testId),
  );
  const index = createMemo(() => content.index.get(locale()));
  const resolver = createMemo<LessonLinkResolver>(() => ({
    resolve: (to: LessonId) => {
      const [u, c, l] = to.split("/");
      if (!u || !c || !l) return undefined;
      const h = content.findLesson(index(), u, c, l);
      if (!h) return undefined;
      return {
        href: `/units/${u}/${c}/${l}`,
        unitTitle: h.unit.title,
        chapterTitle: h.chapter.title,
        lessonTitle: h.lesson.title,
      };
    },
  }));

  return (
    <div class="grid h-dvh grid-rows-[auto_1fr]">
      <TopBar />
      <LessonLinkContext.Provider value={resolver()}>
        <Show
          when={test()}
          fallback={
            <main class="overflow-y-auto p-8">
              <p class="text-sm text-diagnostic-error">
                Placement test{" "}
                <code class="font-mono">{loaderData().testId}</code> is not
                registered.
              </p>
            </main>
          }
        >
          {(t) => (
            <PlacementRunner
              test={t()}
              initialState={loaderData().state}
              onRefresh={() => router.invalidate()}
            />
          )}
        </Show>
      </LessonLinkContext.Provider>
    </div>
  );
}

type Phase = "intro" | "answer" | "feedback" | "done";

type Draft =
  | { kind: "multiple-choice"; selected: number }
  | { kind: "drag-to-reorder"; order: number[] }
  | { kind: "code-markdown"; content: string };

type LocalResult = {
  correct: boolean;
  skipped: boolean;
  payload: unknown;
};

function PlacementRunner(props: {
  test: PlacementTestDef;
  initialState: LoadPlacementStateResponse;
  onRefresh: () => void;
}) {
  const [startedAt] = createSignal(new Date().toISOString());
  const [phase, setPhase] = createSignal<Phase>("intro");
  const [cursor, setCursor] = createSignal(0);
  const [drafts, setDrafts] = createSignal<Record<string, Draft>>({});
  const [results, setResults] = createSignal<Record<string, LocalResult>>({});
  const [submitting, setSubmitting] = createSignal(false);
  const [submitError, setSubmitError] = createSignal<string | undefined>();
  const [serverResult, setServerResult] = createSignal<
    SubmitPlacementResponse | undefined
  >();

  const entries = () => props.test.entries;
  const total = () => entries().length;
  const current = () => entries()[cursor()];
  const draftFor = (id: string): Draft | undefined => drafts()[id];
  const resultFor = (id: string): LocalResult | undefined => results()[id];

  function setDraft(id: string, d: Draft) {
    setDrafts((prev) => ({ ...prev, [id]: d }));
  }

  function canSubmit(): boolean {
    const entry = current();
    if (!entry) return false;
    const d = draftFor(entry.question.id);
    if (!d) return false;
    switch (entry.question.kind) {
      case "multiple-choice":
        return d.kind === "multiple-choice";
      case "drag-to-reorder":
        return d.kind === "drag-to-reorder";
      case "code-markdown":
        return d.kind === "code-markdown" && d.content.trim().length > 0;
      case "code-unit-test":
        return false;
    }
  }

  function gradeLocal(
    question: QuizQuestion,
    d: Draft | undefined,
  ): LocalResult {
    if (!d) return { correct: false, skipped: true, payload: null };
    switch (question.kind) {
      case "multiple-choice":
        if (d.kind !== "multiple-choice")
          return { correct: false, skipped: false, payload: null };
        return {
          correct: d.selected === question.answer,
          skipped: false,
          payload: { selected: d.selected },
        };
      case "drag-to-reorder":
        if (d.kind !== "drag-to-reorder")
          return { correct: false, skipped: false, payload: null };
        return {
          correct: d.order.every((v, i) => v === i),
          skipped: false,
          payload: { order: d.order },
        };
      case "code-markdown":
        if (d.kind !== "code-markdown")
          return { correct: false, skipped: false, payload: null };
        let passed = false;
        try {
          passed = Boolean(question.test(d.content));
        } catch {
          passed = false;
        }
        return {
          correct: passed && d.content.trim().length > 0,
          skipped: false,
          payload: { content: d.content },
        };
      case "code-unit-test":
        return { correct: false, skipped: false, payload: null };
    }
  }

  function submitCurrent() {
    const entry = current();
    if (!entry) return;
    const d = draftFor(entry.question.id);
    const r = gradeLocal(entry.question, d);
    setResults((prev) => ({ ...prev, [entry.question.id]: r }));
    setPhase("feedback");
  }

  function skipCurrent() {
    const entry = current();
    if (!entry) return;
    setResults((prev) => ({
      ...prev,
      [entry.question.id]: { correct: false, skipped: true, payload: null },
    }));
    advance();
  }

  function advance() {
    const next = cursor() + 1;
    if (next >= total()) {
      void finalize();
      return;
    }
    setCursor(next);
    setPhase("answer");
  }

  async function finalize() {
    setSubmitting(true);
    setSubmitError(undefined);
    const payload = {
      placementTestId: props.test.id,
      startedAt: startedAt(),
      submittedAt: new Date().toISOString(),
      answers: entries().map((entry) => {
        const r = results()[entry.question.id] ?? {
          correct: false,
          skipped: true,
          payload: null,
        };
        return {
          questionId: entry.question.id,
          skipped: r.skipped,
          payload: r.payload,
        };
      }),
    };
    try {
      const res = await submitPlacementAttempt({ data: payload });
      setServerResult(res);
      setPhase("done");
      props.onRefresh();
    } catch (err) {
      log.error({ err }, "submitPlacementAttempt failed");
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  function start() {
    setCursor(0);
    setResults({});
    setDrafts({});
    setServerResult(undefined);
    setSubmitError(undefined);
    setPhase("answer");
  }

  return (
    <main class="min-h-0 overflow-y-auto">
      <Switch>
        <Match when={phase() === "intro"}>
          <IntroScreen
            test={props.test}
            attempts={props.initialState.attempts.length}
            passedCount={props.initialState.passedLessonIds.length}
            onStart={start}
          />
        </Match>
        <Match when={phase() === "answer" || phase() === "feedback"}>
          <Show when={current()} keyed>
            {(entry) => (
              <QuestionStep
                entry={entry}
                index={cursor() + 1}
                total={total()}
                draft={draftFor(entry.question.id)}
                setDraft={(d) => setDraft(entry.question.id, d)}
                graded={
                  phase() === "feedback"
                    ? resultFor(entry.question.id)
                    : undefined
                }
                canSubmit={canSubmit()}
                onSkip={skipCurrent}
                onSubmit={submitCurrent}
                onNext={advance}
                submitting={submitting()}
              />
            )}
          </Show>
        </Match>
        <Match when={phase() === "done"}>
          <DoneScreen
            test={props.test}
            response={serverResult()}
            error={submitError()}
            onRetry={finalize}
            onRestart={start}
          />
        </Match>
      </Switch>
    </main>
  );
}

function IntroScreen(props: {
  test: PlacementTestDef;
  attempts: number;
  passedCount: number;
  onStart: () => void;
}) {
  return (
    <div class="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-16">
      <p class="font-mono text-xs uppercase tracking-widest text-foreground-subtle">
        Placement
      </p>
      <h1 class="text-4xl font-semibold tracking-tight">{props.test.title}</h1>
      <Show when={props.test.blurb}>
        <p class="text-base text-foreground-muted">{props.test.blurb}</p>
      </Show>
      <dl class="grid grid-cols-3 gap-4 rounded-lg border border-app-border p-5 text-sm">
        <div>
          <dt class="text-foreground-subtle">Questions</dt>
          <dd class="mt-1 text-2xl font-semibold tabular-nums">
            {props.test.entries.length}
          </dd>
        </div>
        <div>
          <dt class="text-foreground-subtle">Past attempts</dt>
          <dd class="mt-1 text-2xl font-semibold tabular-nums">
            {props.attempts}
          </dd>
        </div>
        <div>
          <dt class="text-foreground-subtle">Lessons passed</dt>
          <dd class="mt-1 text-2xl font-semibold tabular-nums">
            {props.passedCount}
          </dd>
        </div>
      </dl>
      <div class="flex gap-3">
        <button
          type="button"
          onClick={props.onStart}
          class="rounded-md bg-accent-primary px-5 py-2 text-sm font-medium text-background hover:bg-accent-primary"
        >
          Start placement
        </button>
      </div>
    </div>
  );
}

function QuestionStep(props: {
  entry: PlacementQuestionEntry;
  index: number;
  total: number;
  draft: Draft | undefined;
  setDraft: (d: Draft) => void;
  graded: LocalResult | undefined;
  canSubmit: boolean;
  submitting: boolean;
  onSkip: () => void;
  onSubmit: () => void;
  onNext: () => void;
}) {
  const locked = () => props.graded !== undefined;

  const feedback = () => {
    const r = props.graded;
    if (!r) return undefined;
    if (r.correct) {
      return (
        <p class="text-sm text-diagnostic-success">
          Correct. You've placed out of the lessons above.
        </p>
      );
    }
    return (
      <p class="text-sm text-diagnostic-error">
        Not quite - these lessons will stay in your path.
      </p>
    );
  };

  const actions = () => (
    <>
      <Show when={!locked()}>
        <button
          type="button"
          onClick={props.onSkip}
          disabled={props.submitting}
          class="rounded-md border border-background-offset px-4 py-2 text-sm text-foreground-muted hover:border-accent-primary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          Skip
        </button>
        <button
          type="button"
          onClick={props.onSubmit}
          disabled={!props.canSubmit || props.submitting}
          class="rounded-md bg-accent-primary px-5 py-2 text-sm font-medium text-background hover:bg-accent-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          Submit answer
        </button>
      </Show>
      <Show when={locked()}>
        <button
          type="button"
          onClick={props.onNext}
          disabled={props.submitting}
          class="rounded-md bg-accent-primary px-5 py-2 text-sm font-medium text-background hover:bg-accent-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.index === props.total && props.submitting
            ? "Submitting…"
            : props.index === props.total
              ? "Finish"
              : "Next"}
        </button>
      </Show>
    </>
  );

  return (
    <PlacementQuestion
      entry={props.entry}
      index={props.index}
      total={props.total}
      feedback={feedback()}
      actions={actions()}
    >
      <QuestionRenderer
        question={props.entry.question}
        draft={props.draft}
        setDraft={props.setDraft}
        locked={locked()}
        graded={props.graded}
      />
    </PlacementQuestion>
  );
}

function QuestionRenderer(props: {
  question: QuizQuestion;
  draft: Draft | undefined;
  setDraft: (d: Draft) => void;
  locked: boolean;
  graded: LocalResult | undefined;
}) {
  return (
    <Switch>
      <Match when={props.question.kind === "multiple-choice" && props.question}>
        {(q) => (
          <MultipleChoice
            question={q() as MultipleChoiceQuestion}
            draft={
              props.draft?.kind === "multiple-choice" ? props.draft : undefined
            }
            setDraft={(d) => props.setDraft(d)}
            locked={props.locked}
            graded={props.graded}
          />
        )}
      </Match>
      <Match when={props.question.kind === "drag-to-reorder" && props.question}>
        {(q) => (
          <DragReorder
            question={q() as DragReorderQuestion}
            draft={
              props.draft?.kind === "drag-to-reorder" ? props.draft : undefined
            }
            setDraft={(d) => props.setDraft(d)}
            locked={props.locked}
            graded={props.graded}
          />
        )}
      </Match>
      <Match when={props.question.kind === "code-markdown" && props.question}>
        {(q) => (
          <CodeMarkdown
            question={q() as CodeMarkdownQuestion}
            draft={
              props.draft?.kind === "code-markdown" ? props.draft : undefined
            }
            setDraft={(d) => props.setDraft(d)}
            locked={props.locked}
          />
        )}
      </Match>
      <Match when={props.question.kind === "code-unit-test"}>
        <div class="rounded border border-dashed border-app-border p-4 text-sm text-foreground-muted">
          <p class="font-mono text-[11px] uppercase tracking-widest text-foreground-subtle">
            Code question
          </p>
          <div class="prose-sm mt-2 max-w-none text-sm">
            {props.question.prompt}
          </div>
          <p class="mt-4 text-xs">
            Code-graded placement questions aren't runnable yet. Use Skip to
            move on.
          </p>
        </div>
      </Match>
    </Switch>
  );
}

function MultipleChoice(props: {
  question: MultipleChoiceQuestion;
  draft: { kind: "multiple-choice"; selected: number } | undefined;
  setDraft: (d: Draft) => void;
  locked: boolean;
  graded: LocalResult | undefined;
}) {
  const selected = () => props.draft?.selected;
  const correctIndex = () => props.question.answer;
  return (
    <div class="flex flex-col gap-4">
      <div class="prose-sm max-w-none text-base">{props.question.prompt}</div>
      <ol class="flex flex-col gap-2" role="radiogroup">
        <For each={props.question.choices}>
          {(choice, i) => {
            const isSelected = () => selected() === i();
            const state = () => {
              if (!props.locked) return isSelected() ? "selected" : "default";
              if (!props.graded) return isSelected() ? "selected" : "default";
              if (props.graded.correct) {
                return i() === correctIndex() ? "correct" : "muted";
              }
              return isSelected() ? "wrong" : "default";
            };
            const classes = () => {
              const base =
                "flex w-full items-center gap-3 rounded border px-3 py-2 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary";
              switch (state()) {
                case "selected":
                  return `${base} border-accent-primary bg-interactive-active`;
                case "correct":
                  return `${base} border-diagnostic-success bg-background-offset`;
                case "wrong":
                  return `${base} border-diagnostic-error bg-background-offset`;
                case "muted":
                  return `${base} border-background-offset opacity-60`;
                default:
                  return `${base} border-background-offset hover:bg-background-offset`;
              }
            };
            return (
              <li>
                <button
                  type="button"
                  role="radio"
                  aria-checked={isSelected()}
                  disabled={props.locked}
                  class={classes()}
                  onClick={() =>
                    props.setDraft({
                      kind: "multiple-choice",
                      selected: i(),
                    })
                  }
                >
                  <span class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current font-mono text-[10px]">
                    {String.fromCharCode(65 + i())}
                  </span>
                  <span class="flex-1">{choice}</span>
                </button>
              </li>
            );
          }}
        </For>
      </ol>
    </div>
  );
}

function DragReorder(props: {
  question: DragReorderQuestion;
  draft: { kind: "drag-to-reorder"; order: number[] } | undefined;
  setDraft: (d: Draft) => void;
  locked: boolean;
  graded: LocalResult | undefined;
}) {
  const [order, setOrder] = createSignal<number[]>(
    props.draft
      ? props.draft.order
      : shuffle(props.question.items.map((_, i) => i)),
  );

  const onDragEnd = (event: DndDragEvent) => {
    if (!event.draggable || !event.droppable) return;
    const fromId = event.draggable.id;
    const toId = event.droppable.id;
    if (fromId === toId) return;
    const next = (() => {
      const prev = order();
      const fromSlot = prev.indexOf(fromId as number);
      const toSlot = prev.indexOf(toId as number);
      if (fromSlot === -1 || toSlot === -1) return prev;
      const out = [...prev];
      const [picked] = out.splice(fromSlot, 1);
      out.splice(toSlot, 0, picked!);
      return out;
    })();
    setOrder(next);
    props.setDraft({ kind: "drag-to-reorder", order: next });
  };

  return (
    <div class="flex flex-col gap-4">
      <div class="prose-sm max-w-none text-base">{props.question.prompt}</div>
      <p class="text-xs text-foreground-muted">
        Drag the items into the correct order.
      </p>
      <DragDropProvider onDragEnd={onDragEnd} collisionDetector={closestCenter}>
        <DragDropSensors />
        <ol class="flex flex-col gap-2">
          <For each={order()}>
            {(originalIndex, slot) => (
              <PlacementReorderRow
                originalIndex={originalIndex}
                slot={slot()}
                item={props.question.items[originalIndex]!}
                locked={props.locked}
                graded={props.graded !== undefined}
                correctSlot={originalIndex === slot()}
              />
            )}
          </For>
        </ol>
      </DragDropProvider>
    </div>
  );
}

function PlacementReorderRow(props: {
  originalIndex: number;
  slot: number;
  item: import("solid-js").JSX.Element;
  locked: boolean;
  graded: boolean;
  correctSlot: boolean;
}) {
  const draggable = props.locked ? null : createDraggable(props.originalIndex);
  const droppable = props.locked ? null : createDroppable(props.originalIndex);
  const setRef = (el: HTMLLIElement) => {
    if (draggable) draggable(el);
    if (droppable) droppable(el);
  };

  const classes = () => {
    const base = "flex items-center gap-3 rounded border px-3 py-2 text-sm";
    if (props.graded) {
      return props.correctSlot
        ? `${base} border-diagnostic-success bg-background-offset`
        : `${base} border-diagnostic-error bg-background-offset`;
    }
    const grab = props.locked
      ? ""
      : " cursor-grab active:cursor-grabbing touch-none";
    const active = draggable?.isActiveDraggable ? " opacity-50" : "";
    const over = droppable?.isActiveDroppable
      ? " ring-2 ring-interactive-focus"
      : "";
    return `${base} border-background-offset bg-background hover:bg-background-offset${grab}${active}${over}`;
  };

  return (
    <li ref={setRef} class={classes()}>
      <span class="font-mono text-xs text-foreground-muted" aria-hidden="true">
        {props.slot + 1}
      </span>
      <span class="flex-1">{props.item}</span>
      <Show when={!props.locked}>
        <span class="text-foreground-muted">⠿</span>
      </Show>
    </li>
  );
}

function CodeMarkdown(props: {
  question: CodeMarkdownQuestion;
  draft: { kind: "code-markdown"; content: string } | undefined;
  setDraft: (d: Draft) => void;
  locked: boolean;
}) {
  return (
    <div class="flex flex-col gap-4">
      <div class="prose-sm max-w-none text-base">{props.question.prompt}</div>
      <textarea
        class="min-h-[14rem] rounded border border-background-offset bg-editor-background px-3 py-2 font-mono text-sm text-token-default focus:border-accent-primary focus:outline-none"
        value={props.draft?.content ?? ""}
        disabled={props.locked}
        onInput={(e) =>
          props.setDraft({
            kind: "code-markdown",
            content: (e.target as HTMLTextAreaElement).value,
          })
        }
      />
    </div>
  );
}

function DoneScreen(props: {
  test: PlacementTestDef;
  response: SubmitPlacementResponse | undefined;
  error: string | undefined;
  onRetry: () => void;
  onRestart: () => void;
}) {
  const newlyPassedEntries = createMemo(() => {
    const r = props.response;
    if (!r) return [] as LessonId[];
    return r.newlyPassedLessonIds as LessonId[];
  });

  return (
    <div class="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-16">
      <Show when={props.error}>
        {(err) => (
          <section class="rounded-lg border border-diagnostic-error bg-background-offset p-5">
            <p class="font-mono text-xs uppercase tracking-widest text-diagnostic-error">
              Submission failed
            </p>
            <p class="mt-2 text-sm">{err()}</p>
            <button
              type="button"
              onClick={props.onRetry}
              class="mt-4 rounded border border-background-offset px-3 py-1 text-xs hover:bg-background-offset"
            >
              Retry submission
            </button>
          </section>
        )}
      </Show>
      <Show when={props.response}>
        {(r) => (
          <>
            <p class="font-mono text-xs uppercase tracking-widest text-foreground-subtle">
              Placement complete
            </p>
            <h1 class="text-4xl font-semibold tracking-tight">
              {props.test.title}
            </h1>
            <dl class="grid grid-cols-3 gap-4 rounded-lg border border-app-border p-5 text-sm">
              <div>
                <dt class="text-foreground-subtle">Correct</dt>
                <dd class="mt-1 text-2xl font-semibold tabular-nums text-diagnostic-success">
                  {r().answers.filter((a) => a.correct).length}
                </dd>
              </div>
              <div>
                <dt class="text-foreground-subtle">Skipped</dt>
                <dd class="mt-1 text-2xl font-semibold tabular-nums">
                  {r().answers.filter((a) => a.skipped).length}
                </dd>
              </div>
              <div>
                <dt class="text-foreground-subtle">Newly passed</dt>
                <dd class="mt-1 text-2xl font-semibold tabular-nums text-accent-primary">
                  {r().newlyPassedLessonIds.length}
                </dd>
              </div>
            </dl>
            <section class="rounded-lg border border-app-border p-5">
              <h2 class="font-mono text-[11px] uppercase tracking-widest text-foreground-subtle">
                Lessons you placed out of
              </h2>
              <Show
                when={newlyPassedEntries().length > 0}
                fallback={
                  <p class="mt-2 text-sm text-foreground-muted">
                    No new lessons were placed out this attempt.
                  </p>
                }
              >
                <ul class="mt-3 flex flex-wrap gap-2">
                  <For each={newlyPassedEntries()}>
                    {(id) => <PassedLesson id={id} />}
                  </For>
                </ul>
              </Show>
            </section>
            <div class="flex gap-3">
              <Link
                to="/"
                class="rounded-md bg-accent-primary px-5 py-2 text-sm font-medium text-background hover:bg-accent-primary"
              >
                Back to course
              </Link>
              <button
                type="button"
                onClick={props.onRestart}
                class="rounded-md border border-background-offset px-4 py-2 text-sm text-foreground-muted hover:border-accent-primary hover:text-foreground"
              >
                Retake placement
              </button>
            </div>
          </>
        )}
      </Show>
    </div>
  );
}

function PassedLesson(props: { id: LessonId }) {
  const locale = useLocale();
  const index = createMemo(() => content.index.get(locale()));
  const link = createMemo(() => {
    const [u, c, l] = props.id.split("/");
    if (!u || !c || !l) return undefined;
    const h = content.findLesson(index(), u, c, l);
    if (!h) return undefined;
    return {
      href: `/units/${u}/${c}/${l}`,
      unitTitle: h.unit.title,
      chapterTitle: h.chapter.title,
      lessonTitle: h.lesson.title,
    };
  });
  return (
    <li>
      <Show
        when={link()}
        fallback={
          <span class="text-xs font-mono text-foreground-muted">
            {props.id}
          </span>
        }
      >
        {(l) => (
          <LessonLink
            href={l().href}
            unitTitle={l().unitTitle}
            chapterTitle={l().chapterTitle}
            lessonTitle={l().lessonTitle}
          />
        )}
      </Show>
    </li>
  );
}

function shuffle<T>(arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
