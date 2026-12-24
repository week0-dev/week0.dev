import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import { createDroppable, useDragDropContext } from "@thisbeyond/solid-dnd";
import { useWorkbench } from "./context";
import { setActiveTab } from "./tree";
import { TabChip } from "./visuals/TabChip";
import { PanelContent } from "./PanelContent";
import { computeZone, zoneToOverlayRect } from "./zone";
import type { DropZone, StackNode } from "./types";

export type TabStackProps = { readonly node: StackNode };

export function TabStack(props: TabStackProps) {
  const ctx = useWorkbench();
  const dndCtx = useDragDropContext();
  const droppable = createDroppable(`stack:${props.node.id}`, {
    stackId: props.node.id,
  });

  let rootRef: HTMLElement | undefined;
  let tabBarRef: HTMLDivElement | undefined;

  const [zone, setZone] = createSignal<DropZone | null>(null);

  const clearZone = () => {
    if (zone() !== null) setZone(null);
    const current = ctx.activeDrop();
    if (
      current &&
      current.kind === "tab" &&
      current.stackId === props.node.id
    ) {
      ctx.setActiveDrop(null);
    }
  };

  // Track the active droppable + sensor coordinates reactively; recompute our
  // zone whenever we are the hovered stack. Read x/y explicitly so solid's
  // reactivity tracks per-move mutations of the `current` coord object, not
  // just reassignments of its reference.
  createEffect(() => {
    if (!dndCtx) return;
    const [state] = dndCtx;
    const activeDroppableId = state.active.droppableId;
    const isUs = activeDroppableId === `stack:${props.node.id}`;
    if (!isUs) {
      clearZone();
      return;
    }
    const sensor = state.active.sensor;
    if (!sensor || !rootRef) return;
    const cx = sensor.coordinates.current.x;
    const cy = sensor.coordinates.current.y;

    const rect = rootRef.getBoundingClientRect();
    const tabBarRect = tabBarRef?.getBoundingClientRect();
    const tabBarBottom = tabBarRect ? tabBarRect.bottom : rect.top;

    const tabEls = tabBarRef
      ? Array.from(tabBarRef.querySelectorAll<HTMLElement>("[data-tab-id]"))
      : [];
    const tabMidpointsX = tabEls.map((el) => {
      const r = el.getBoundingClientRect();
      return r.left + r.width / 2;
    });

    const next = computeZone({
      cursor: { x: cx, y: cy },
      stackRect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      },
      tabBarBottom,
      tabMidpointsX,
    });

    setZone(next);
    ctx.setActiveDrop({ kind: "tab", stackId: props.node.id, zone: next });
  });

  onCleanup(() => {
    const current = ctx.activeDrop();
    if (
      current &&
      current.kind === "tab" &&
      current.stackId === props.node.id
    ) {
      ctx.setActiveDrop(null);
    }
  });

  const overlayRect = () => {
    const z = zone();
    if (!z) return null;
    return zoneToOverlayRect(z);
  };

  // For reorder zones, position a vertical indicator at the insertion x.
  const reorderIndicatorX = () => {
    const z = zone();
    if (!z || z.kind !== "reorder") return null;
    if (!tabBarRef) return null;
    const tabEls = Array.from(
      tabBarRef.querySelectorAll<HTMLElement>("[data-tab-id]"),
    );
    const lastEl = tabEls.at(-1);
    if (!lastEl) return 0;
    const targetEl = tabEls[z.index];
    if (!targetEl) {
      const last = lastEl.getBoundingClientRect();
      const base = tabBarRef.getBoundingClientRect();
      return last.right - base.left;
    }
    const target = targetEl.getBoundingClientRect();
    const base = tabBarRef.getBoundingClientRect();
    return target.left - base.left;
  };

  const onTabsKeyDown = (e: KeyboardEvent) => {
    const tabs = props.node.tabs;
    if (tabs.length === 0) return;
    const i = tabs.indexOf(props.node.active);
    let next: string | undefined;
    if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
    else if (e.key === "ArrowLeft")
      next = tabs[(i - 1 + tabs.length) % tabs.length];
    else if (e.key === "Home") next = tabs[0];
    else if (e.key === "End") next = tabs[tabs.length - 1];
    if (next !== undefined) {
      e.preventDefault();
      console.log("[TabStack] activate (keyboard)", {
        stackId: props.node.id,
        key: e.key,
        tabId: next,
      });
      ctx.applyLayout(setActiveTab(ctx.layout(), props.node.id, next));
    }
  };

  const setRootRef = (el: HTMLElement) => {
    rootRef = el;
    droppable(el);
  };

  return (
    <section
      ref={setRootRef}
      data-stack-id={props.node.id}
      data-testid={`wb-stack-${props.node.id}`}
      class="wb-stack relative flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden"
    >
      <div
        ref={(el) => (tabBarRef = el)}
        role="tablist"
        aria-label="Panel tabs"
        onKeyDown={onTabsKeyDown}
        tabIndex={0}
        class="relative flex shrink-0 items-stretch overflow-x-auto border-b border-background-offset bg-background-offset [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <For each={props.node.tabs}>
          {(tabId) => (
            <TabChip
              tabId={tabId}
              stackId={props.node.id}
              active={tabId === props.node.active}
              onActivate={() => {
                if (tabId !== props.node.active) {
                  console.log("[TabStack] activate (click)", {
                    stackId: props.node.id,
                    tabId,
                    from: props.node.active,
                  });
                }
                ctx.applyLayout(
                  setActiveTab(ctx.layout(), props.node.id, tabId),
                );
              }}
            />
          )}
        </For>
        <Show
          when={ctx.registry()[props.node.active]?.headerActions}
          // See PanelContent for the `keyed` rationale - swapping active
          // tab to another registered entry doesn't flip truthy state, so
          // non-keyed Show would freeze the first-rendered actions in DOM.
          keyed
        >
          {(actions) => (
            <div
              data-testid={`wb-header-actions-${props.node.id}`}
              class="ml-auto flex shrink-0 items-center gap-2"
            >
              {actions()}
            </div>
          )}
        </Show>
        <Show when={zone()?.kind === "reorder" && reorderIndicatorX() !== null}>
          <div
            data-testid={`wb-reorder-${props.node.id}`}
            class="pointer-events-none absolute top-0 h-full w-0.5 bg-accent-primary transition-[left] duration-75 ease-out"
            style={{ left: `${reorderIndicatorX()}px` }}
          />
        </Show>
      </div>
      <div class="relative min-h-0 flex-1 overflow-hidden">
        <PanelContent tabId={props.node.active} />
        <Show when={overlayRect()}>
          {(r) => (
            <div
              data-testid={`wb-overlay-${props.node.id}`}
              data-zone={
                zone()?.kind === "edge"
                  ? (zone() as { kind: "edge"; edge: string }).edge
                  : zone()?.kind
              }
              class="pointer-events-none absolute z-10 border border-accent-primary bg-interactive-active transition-[top,left,width,height] duration-75 ease-out"
              style={{
                top: `${r().top}%`,
                left: `${r().left}%`,
                width: `${r().width}%`,
                height: `${r().height}%`,
              }}
            />
          )}
        </Show>
      </div>
    </section>
  );
}
