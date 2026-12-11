import {
  createEffect,
  createSignal,
  For,
  onCleanup,
  Show,
  type JSX,
} from "solid-js";
import {
  createDraggable,
  createDroppable,
  useDragDropContext,
} from "@thisbeyond/solid-dnd";
import { useWorkbench } from "../context";
import type { PanelLayout, StackNode } from "../types";
import { findStackContainingTab } from "../tree";

/**
 * Data carried on a drag from the Layout tree. Checked in
 * `Workbench.tsx`'s global drag-end handler.
 */
export type TreeDragData =
  | {
      readonly kind: "tree-node";
      readonly nodeKind: "split" | "stack";
      readonly sourceId: string;
    }
  | {
      readonly kind: "tree-node";
      readonly nodeKind: "tab";
      readonly tabId: string;
      readonly sourceStackId: string;
    };

/**
 * Data a drop target advertises. Position-in-zone (before/after/into)
 * is resolved from pointer-y against the row rect and written into
 * context `activeDrop` so the drag-end handler can read it.
 */
export type TreeDropData = {
  readonly kind: "tree-row";
  readonly targetKind: "split" | "stack" | "tab";
  readonly targetId: string;
};

export function LayoutTree(props: { readonly root: PanelLayout }) {
  return (
    <ul role="tree" class="flex flex-col py-1 text-xs">
      <NodeRow node={props.root} depth={0} />
    </ul>
  );
}

function NodeRow(props: {
  readonly node: PanelLayout;
  readonly depth: number;
}) {
  return (
    <>
      <Show
        when={props.node.kind === "split"}
        fallback={
          <StackRow node={props.node as StackNode} depth={props.depth} />
        }
      >
        <SplitRow
          node={props.node as Extract<PanelLayout, { kind: "split" }>}
          depth={props.depth}
        />
      </Show>
    </>
  );
}

function SplitRow(props: {
  readonly node: Extract<PanelLayout, { kind: "split" }>;
  readonly depth: number;
}) {
  const label = () =>
    props.node.direction === "horizontal"
      ? "Split (horizontal)"
      : "Split (vertical)";
  const icon = () => (
    <span aria-hidden="true">
      {props.node.direction === "horizontal" ? "⇔" : "⇕"}
    </span>
  );
  return (
    <>
      <TreeRow
        nodeId={props.node.id}
        label={label()}
        icon={icon()}
        depth={props.depth}
        draggable={{
          kind: "tree-node",
          nodeKind: "split",
          sourceId: props.node.id,
        }}
        droppable={{
          kind: "tree-row",
          targetKind: "split",
          targetId: props.node.id,
        }}
      />
      <For each={props.node.children}>
        {(child) => <NodeRow node={child} depth={props.depth + 1} />}
      </For>
    </>
  );
}

function StackRow(props: { readonly node: StackNode; readonly depth: number }) {
  const ctx = useWorkbench();
  const activeTitle = () => {
    const raw = ctx.registry()[props.node.active]?.title;
    if (raw === undefined) return props.node.active || "";
    return typeof raw === "function" ? raw() : raw;
  };
  const label = () =>
    `Stack (${props.node.tabs.length} tab${props.node.tabs.length === 1 ? "" : "s"})`;
  return (
    <>
      <TreeRow
        nodeId={props.node.id}
        label={label()}
        icon={<span aria-hidden="true">▭</span>}
        suffix={activeTitle()}
        depth={props.depth}
        draggable={{
          kind: "tree-node",
          nodeKind: "stack",
          sourceId: props.node.id,
        }}
        droppable={{
          kind: "tree-row",
          targetKind: "stack",
          targetId: props.node.id,
        }}
      />
      <For each={props.node.tabs}>
        {(tabId) => (
          <TabRow
            tabId={tabId}
            stackId={props.node.id}
            depth={props.depth + 1}
          />
        )}
      </For>
    </>
  );
}

function TabRow(props: {
  readonly tabId: string;
  readonly stackId: string;
  readonly depth: number;
}) {
  const ctx = useWorkbench();
  const title = () => {
    const raw = ctx.registry()[props.tabId]?.title;
    if (raw === undefined) return props.tabId;
    return typeof raw === "function" ? raw() : raw;
  };
  const customIcon = () => ctx.registry()[props.tabId]?.icon;
  const defaultIcon = <span aria-hidden="true">·</span>;
  return (
    <TreeRow
      nodeId={`tab:${props.stackId}:${props.tabId}`}
      label={title()}
      icon={
        <Show when={customIcon()} fallback={defaultIcon}>
          {(ic) => <>{ic()()}</>}
        </Show>
      }
      depth={props.depth}
      draggable={{
        kind: "tree-node",
        nodeKind: "tab",
        tabId: props.tabId,
        sourceStackId: props.stackId,
      }}
      droppable={{
        kind: "tree-row",
        targetKind: "tab",
        targetId: props.tabId,
      }}
    />
  );
}

function TreeRow(props: {
  readonly nodeId: string;
  readonly label: string;
  readonly icon: JSX.Element;
  readonly suffix?: string;
  readonly depth: number;
  readonly draggable: TreeDragData;
  readonly droppable: TreeDropData;
}) {
  const ctx = useWorkbench();
  const dndCtx = useDragDropContext();

  const draggableId = `tree-drag:${props.nodeId}`;
  const droppableId = `tree-drop:${props.nodeId}`;
  const draggable = createDraggable(draggableId, props.draggable);
  const droppable = createDroppable(droppableId, props.droppable);

  let rowRef: HTMLDivElement | undefined;
  const [position, setPosition] = createSignal<
    "before" | "after" | "into" | null
  >(null);

  const canAcceptInto =
    props.droppable.targetKind === "split" ||
    props.droppable.targetKind === "stack";

  createEffect(() => {
    if (!dndCtx) return;
    const [state] = dndCtx;
    const activeDroppableId = state.active.droppableId;
    const isUs = activeDroppableId === droppableId;
    if (!isUs) {
      const current = ctx.activeDrop();
      if (
        current &&
        current.kind === "tree" &&
        current.targetId === props.droppable.targetId
      ) {
        // Another row owns the active drop now; drop ours.
      }
      if (position() !== null) setPosition(null);
      return;
    }
    const sensor = state.active.sensor;
    if (!sensor || !rowRef) return;
    const cy = sensor.coordinates.current.y;
    const rect = rowRef.getBoundingClientRect();
    const rel = (cy - rect.top) / Math.max(1, rect.height);
    let next: "before" | "after" | "into";
    if (canAcceptInto) {
      if (rel < 1 / 3) next = "before";
      else if (rel > 2 / 3) next = "after";
      else next = "into";
    } else {
      next = rel < 0.5 ? "before" : "after";
    }
    setPosition(next);
    ctx.setActiveDrop({
      kind: "tree",
      targetId: props.droppable.targetId,
      position: next,
    });
  });

  onCleanup(() => {
    const current = ctx.activeDrop();
    if (
      current &&
      current.kind === "tree" &&
      current.targetId === props.droppable.targetId
    ) {
      ctx.setActiveDrop(null);
    }
  });

  const setRowRef = (el: HTMLDivElement) => {
    rowRef = el;
    droppable(el);
  };

  return (
    <li class="relative list-none">
      <div
        ref={setRowRef}
        data-tree-row={props.nodeId}
        data-position={position()}
        class="group relative flex items-center gap-1.5 border border-transparent px-2 py-1 data-[position=into]:border-accent-primary data-[position=into]:bg-interactive-active"
        style={{ "padding-left": `${8 + props.depth * 14}px` }}
      >
        <Show when={position() === "before"}>
          <div class="pointer-events-none absolute left-0 right-0 top-0 h-0.5 bg-accent-primary" />
        </Show>
        <Show when={position() === "after"}>
          <div class="pointer-events-none absolute left-0 right-0 bottom-0 h-0.5 bg-accent-primary" />
        </Show>
        <button
          // @ts-expect-error — solid-dnd directive
          use:draggable
          type="button"
          data-dragging={draggable.isActiveDraggable}
          class="flex flex-1 min-w-0 cursor-grab select-none items-center gap-1.5 text-left text-foreground hover:text-foreground data-[dragging=true]:opacity-40"
          style={{ "touch-action": "none" }}
          title={props.label}
        >
          <span class="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center text-foreground-subtle">
            {props.icon}
          </span>
          <span class="truncate">{props.label}</span>
          <Show when={props.suffix}>
            <span class="truncate text-foreground-subtle">
              — {props.suffix}
            </span>
          </Show>
        </button>
      </div>
    </li>
  );
}

// Exported for callers that need to resolve a tab's stack when wiring
// the drag-end handler.
export { findStackContainingTab };
