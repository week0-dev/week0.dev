import { For, Show, createEffect, createMemo, createSignal } from "solid-js";
import {
  closestCenter,
  createSortable,
  DragDropProvider,
  DragDropSensors,
  SortableProvider,
  useDragDropContext,
  type CollisionDetector,
  type DragEvent as DndDragEvent,
} from "@thisbeyond/solid-dnd";
import type { DragReorderQuestion } from "@learnrobotics/content/types";
import { useQuiz } from "./quiz-store";

export function DragReorderPane(props: { question: DragReorderQuestion }) {
  const quiz = useQuiz();

  // Local ordering state; order[i] is the original index of the item in slot i.
  const [order, setOrder] = createSignal<number[]>(
    quiz.shuffledOrderFor(props.question.id, props.question.items.length),
  );
  const [moved, setMoved] = createSignal(false);

  // Re-shuffle whenever the quiz returns to the in-progress state
  // (first mount + every Retake). `shuffledOrderFor`'s cache was cleared
  // by `reset()`, so this always picks up a fresh permutation.
  createEffect(() => {
    if (quiz.status() === "in-progress") {
      setOrder(
        quiz.shuffledOrderFor(props.question.id, props.question.items.length),
      );
      setMoved(false);
    }
  });

  // Mirror local order into the quiz draft so submission can grade it.
  // Only write a draft once the user has actually dragged something —
  // otherwise the initial shuffle would count as an "answered" question
  // for progress purposes.
  createEffect(() => {
    if (!moved()) return;
    quiz.setDraft(props.question.id, {
      kind: "drag-to-reorder",
      order: order(),
    });
  });

  const locked = () => quiz.isLocked(props.question.id);
  const result = createMemo(() =>
    quiz.results().find((r) => r.questionId === props.question.id),
  );
  const showHint = () =>
    quiz.hasAttempted(props.question.id) &&
    !locked() &&
    props.question.hint !== undefined;

  // closestCenter includes the active draggable in its search. Because
  // SortableProvider slides the active item's droppable layout toward its
  // sorted position, the dragged item's own droppable often wins "closest"
  // mid-transition — creating phantom gaps where no neighbour registers.
  // Excluding the active draggable before delegating fixes it.
  const collisionDetector: CollisionDetector = (draggable, droppables, ctx) =>
    closestCenter(
      draggable,
      droppables.filter((d) => d.id !== draggable.id),
      ctx,
    );

  const onDragEnd = (event: DndDragEvent) => {
    if (!event.draggable || !event.droppable) return;
    const fromId = event.draggable.id;
    const toId = event.droppable.id;
    if (fromId === toId) return;
    setOrder((prev) => {
      const fromSlot = prev.indexOf(fromId as number);
      const toSlot = prev.indexOf(toId as number);
      if (fromSlot === -1 || toSlot === -1) return prev;
      const next = [...prev];
      const [picked] = next.splice(fromSlot, 1);
      next.splice(toSlot, 0, picked!);
      return next;
    });
    setMoved(true);
  };

  return (
    <div class="flex flex-col gap-3">
      <div class="prose max-w-none text-sm">{props.question.prompt}</div>
      <p class="text-xs text-foreground-muted">
        Drag the items into the correct order.
      </p>
      <DragDropProvider
        onDragEnd={onDragEnd}
        collisionDetector={collisionDetector}
      >
        <DragDropSensors />
        <SortableProvider ids={order()}>
          <ol class="flex flex-col gap-2">
            <For each={order()}>
              {(originalIndex, slot) => (
                <ReorderRow
                  originalIndex={originalIndex}
                  slot={slot()}
                  item={props.question.items[originalIndex]!}
                  locked={locked()}
                  graded={result() !== undefined}
                  correctSlot={originalIndex === slot()}
                />
              )}
            </For>
          </ol>
        </SortableProvider>
      </DragDropProvider>
      <Show when={result()}>
        {(r) => (
          <p
            class={
              r().correct
                ? "text-xs text-diagnostic-success"
                : "text-xs text-diagnostic-error"
            }
          >
            {r().correct ? "Correct." : "Incorrect."}
          </p>
        )}
      </Show>
      <Show when={showHint()}>
        <aside
          class="rounded border border-background-offset bg-background-offset/30 px-3 py-2 text-xs text-foreground-muted"
          role="note"
        >
          <span class="mr-1 font-mono text-[10px] uppercase tracking-widest text-foreground-subtle">
            Hint
          </span>
          {props.question.hint}
        </aside>
      </Show>
    </div>
  );
}

function ReorderRow(props: {
  originalIndex: number;
  slot: number;
  item: import("solid-js").JSX.Element;
  locked: boolean;
  graded: boolean;
  correctSlot: boolean;
}) {
  const sortable = props.locked ? null : createSortable(props.originalIndex);
  const [dnd] = useDragDropContext()!;
  const anyDragging = () => dnd.active.draggableId !== null;
  const setRef = (el: HTMLLIElement) => {
    if (sortable) sortable(el);
  };

  const classes = () => {
    const base = "flex items-center gap-3 rounded border px-3 py-2 text-sm";
    if (props.graded) {
      return props.correctSlot
        ? `${base} border-diagnostic-success bg-diagnostic-success/10`
        : `${base} border-diagnostic-error bg-diagnostic-error/10`;
    }
    const grab = props.locked
      ? ""
      : " cursor-grab active:cursor-grabbing touch-none";
    // Peers slide to their new positions; the active draggable must
    // follow the pointer frame-by-frame, so it opts out of the transition.
    const slide = sortable?.isActiveDraggable
      ? " opacity-50"
      : " transition-transform duration-200 ease-out";
    // Suppress hover while any row is being dragged — the pointer sweeps
    // across neighbours and the hover background flickers otherwise.
    const hover = anyDragging() ? "" : " hover:bg-background-offset";
    return `${base} border-background-offset bg-background${hover}${grab}${slide}`;
  };

  return (
    <li ref={setRef} class={classes()}>
      <span
        class="font-mono text-xs text-foreground-muted"
        aria-hidden="true"
      >
        {props.slot + 1}
      </span>
      <span class="flex-1">{props.item}</span>
      <Show when={!props.locked}>
        <span class="text-foreground-muted">⠿</span>
      </Show>
    </li>
  );
}
