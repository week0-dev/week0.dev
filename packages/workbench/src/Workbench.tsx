import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import { createStore, produce } from "solid-js/store";
import {
  DragDropProvider,
  DragDropSensors,
  DragOverlay,
  type DragEvent,
} from "@thisbeyond/solid-dnd";
import {
  WorkbenchContext,
  type ActiveDrop,
  type OpenPanelOptions,
} from "./context";
import type { PanelEntry, PanelLayout, PanelRegistry } from "./types";
import {
  applyDrop,
  collectStackIds,
  findNodeById,
  findParentOf,
  findStackById,
  findStackContainingTab,
  focusTab,
  insertTab,
  moveNode,
  moveTabToStack,
  normalizeLayout,
  removeTab,
} from "./tree";
import { LayoutNode } from "./layout/LayoutNode";
import { WORKBENCH_LAYOUT_PANEL_ID } from "./ids";
import { LayoutTab } from "./layout/LayoutTab";

export type WorkbenchProps = {
  readonly layout: PanelLayout;
  readonly registry: PanelRegistry;
  readonly onLayoutChange?: (next: PanelLayout) => void;
  /**
   * Called when the built-in Layout tab's "Reset" button is clicked.
   * Typically wired to the same callable the consumer passes to
   * `createPersistedLayout`'s seeder — i.e. the default layout tree.
   * When absent, the Reset button renders disabled.
   */
  readonly rebuildLayout?: () => PanelLayout;
};

export function Workbench(props: WorkbenchProps) {
  const [activeDrop, setActiveDrop] = createSignal<ActiveDrop | null>(null);

  // Extension registry — panels registered imperatively at runtime via
  // `registerPanel`. Merged on top of the static prop registry at read
  // time, with static entries winning on id collision so persisted
  // layouts stay deterministic.
  const [extensionRegistry, setExtensionRegistry] = createStore<PanelRegistry>(
    {},
  );
  const mergedRegistry = createMemo<PanelRegistry>(() => ({
    ...extensionRegistry,
    ...props.registry,
  }));

  // Auto-register the built-in Layout tab. Static prop-registry entries
  // win on collision (see mergedRegistry order above), so a consumer can
  // still override it.
  createEffect(() => {
    const dispose = registerPanel(WORKBENCH_LAYOUT_PANEL_ID, {
      title: "Layout",
      content: () => <LayoutTab />,
    });
    onCleanup(dispose);
  });

  const emit = (next: PanelLayout) => {
    if (props.onLayoutChange) props.onLayoutChange(next);
  };

  const handleDragEnd = (event: DragEvent) => {
    const drop = activeDrop();
    const data = event.draggable.data as Record<string, unknown> | undefined;

    // Layout-tree drag: dispatched by LayoutTree rows.
    if (data?.kind === "tree-node" && drop?.kind === "tree") {
      const next = applyTreeDrop(props.layout, data, drop);
      console.log("[Workbench] tree-drop", {
        source: data,
        target: drop,
        applied: next !== props.layout,
      });
      if (next !== props.layout) emit(next);
      setActiveDrop(null);
      return;
    }

    // Default: tab drag (no explicit kind for back-compat with TabChip).
    const sourceStackId =
      typeof data?.sourceStackId === "string" ? data.sourceStackId : undefined;
    const tabId = typeof data?.tabId === "string" ? data.tabId : undefined;
    if (!drop || drop.kind !== "tab" || !sourceStackId || !tabId) {
      console.log("[Workbench] drag cancelled", {
        tabId,
        sourceStackId,
        dropKind: drop?.kind,
      });
      setActiveDrop(null);
      return;
    }
    const next = applyDrop(props.layout, sourceStackId, tabId, {
      stackId: drop.stackId,
      zone: drop.zone,
    });
    console.log("[Workbench] tab-drop", {
      tabId,
      sourceStackId,
      targetStackId: drop.stackId,
      zone: drop.zone,
      applied: next !== props.layout,
    });
    if (next !== props.layout) emit(next);
    setActiveDrop(null);
  };

  const registerPanel = (id: string, entry: PanelEntry): (() => void) => {
    setExtensionRegistry(
      produce((r) => {
        r[id] = entry;
      }),
    );
    return () => {
      setExtensionRegistry(
        produce((r) => {
          delete r[id];
        }),
      );
    };
  };

  // Pick a reasonable target stack when the caller didn't name one.
  // Prefers the stack that holds the layout's current active tab;
  // falls back to the first stack via depth-first id collection.
  const pickDefaultStack = (layout: PanelLayout): string | undefined => {
    const stackIds = collectStackIds(layout);
    if (stackIds.length === 0) return undefined;
    // Find the first stack with a non-empty active tab — that's where
    // the user is currently looking.
    const activeCarrier = findActiveStackId(layout);
    return activeCarrier ?? stackIds[0];
  };

  const openPanel = (id: string, options?: OpenPanelOptions): void => {
    if (options?.entry) registerPanel(id, options.entry);
    // Already in the layout — focus instead of duplicating.
    const existingStack = findStackContainingTab(props.layout, id);
    if (existingStack) {
      console.log("[Workbench] openPanel refocus", {
        tabId: id,
        stackId: existingStack.id,
      });
      emit(focusTab(props.layout, id));
      return;
    }
    const target = options?.stackId ?? pickDefaultStack(props.layout);
    if (!target) {
      console.log("[Workbench] openPanel no-target", { tabId: id });
      return;
    }
    const targetStack = findStackById(props.layout, target);
    const index = targetStack ? targetStack.tabs.length : 0;
    const next = insertTab(props.layout, target, id, index, {
      activate: options?.activate ?? true,
    });
    console.log("[Workbench] openPanel insert", {
      tabId: id,
      stackId: target,
      index,
      activate: options?.activate ?? true,
      registered: !!options?.entry,
    });
    if (next !== props.layout) emit(next);
  };

  const closePanel = (id: string): void => {
    let working = props.layout;
    let removedFrom = 0;
    for (;;) {
      const owner = findStackContainingTab(working, id);
      if (!owner) break;
      removedFrom++;
      working = removeTab(working, owner.id, id);
    }
    working = normalizeLayout(working);
    console.log("[Workbench] closePanel", {
      tabId: id,
      removedFrom,
      applied: working !== props.layout,
    });
    if (working !== props.layout) emit(working);
  };

  const focusPanel = (id: string): void => {
    const next = focusTab(props.layout, id);
    console.log("[Workbench] focusPanel", {
      tabId: id,
      applied: next !== props.layout,
    });
    if (next !== props.layout) emit(next);
  };

  return (
    <WorkbenchContext.Provider
      value={{
        registry: mergedRegistry,
        layout: () => props.layout,
        applyLayout: emit,
        activeDrop,
        setActiveDrop,
        registerPanel,
        openPanel,
        closePanel,
        focusPanel,
        get rebuildLayout() {
          return props.rebuildLayout;
        },
      }}
    >
      <DragDropProvider onDragEnd={handleDragEnd}>
        <DragDropSensors />
        <div
          data-testid="wb-root"
          // `overflow-hidden` is the hard structural guarantee: nothing
          // inside the layout tree can grow the workbench wider or
          // taller than its slot. Individual Split/TabStack/pane layers
          // already carry `min-w-0 / min-h-0 / overflow-hidden`, but a
          // single leaf that forgets one of those would otherwise be
          // able to push the whole page wider than the viewport. This
          // clips the leak at the root so panel bugs stay local.
          class="relative flex h-full min-h-0 w-full min-w-0 overflow-hidden"
        >
          <LayoutNode node={props.layout} />
        </div>
        <DragOverlay>
          {(active) => {
            const data = (active?.data ?? {}) as Record<string, unknown>;
            // Tree-node drag — synthesise a label from the node kind.
            if (data.kind === "tree-node") {
              let label = "";
              if (data.nodeKind === "tab" && typeof data.tabId === "string") {
                const raw = mergedRegistry()[data.tabId]?.title;
                label =
                  (typeof raw === "function" ? (raw as () => string)() : raw) ??
                  data.tabId;
              } else if (data.nodeKind === "split") {
                label = "Split";
              } else if (data.nodeKind === "stack") {
                label = "Stack";
              }
              return (
                <div class="pointer-events-none inline-flex items-center gap-1.5 border border-accent-primary bg-background px-3 py-1 text-xs text-foreground shadow-lg">
                  {label}
                </div>
              );
            }
            // Tab chip drag (unlabelled kind for back-compat).
            const tabId =
              typeof data.tabId === "string" ? data.tabId : undefined;
            const raw = tabId ? mergedRegistry()[tabId]?.title : undefined;
            const title =
              (typeof raw === "function" ? (raw as () => string)() : raw) ??
              tabId ??
              "";
            return (
              <div class="pointer-events-none inline-flex items-center gap-1.5 border border-accent-primary bg-background px-3 py-1 text-xs text-foreground shadow-lg">
                {title}
              </div>
            );
          }}
        </DragOverlay>
      </DragDropProvider>
    </WorkbenchContext.Provider>
  );
}

// ---- Local helpers --------------------------------------------------------

type TreeDropContext = {
  readonly kind: "tree";
  readonly targetId: string;
  readonly position: "before" | "after" | "into";
};

function applyTreeDrop(
  layout: PanelLayout,
  source: Record<string, unknown>,
  drop: TreeDropContext,
): PanelLayout {
  const nodeKind = source.nodeKind;

  if (nodeKind === "tab") {
    const tabId = typeof source.tabId === "string" ? source.tabId : undefined;
    if (!tabId) return layout;

    if (drop.position === "into") {
      // Only valid when target is a stack — append the tab at the end.
      const stack = findStackById(layout, drop.targetId);
      if (!stack) return layout;
      return moveTabToStack(layout, tabId, stack.id, stack.tabs.length);
    }
    // before/after: target must be another tab; move inside that tab's stack.
    const targetStack = findStackContainingTab(layout, drop.targetId);
    if (!targetStack) return layout;
    const targetIndex = targetStack.tabs.indexOf(drop.targetId);
    if (targetIndex === -1) return layout;
    const insertIndex =
      drop.position === "after" ? targetIndex + 1 : targetIndex;
    return moveTabToStack(layout, tabId, targetStack.id, insertIndex);
  }

  if (nodeKind === "split" || nodeKind === "stack") {
    const sourceId =
      typeof source.sourceId === "string" ? source.sourceId : undefined;
    if (!sourceId) return layout;

    if (drop.position === "into") {
      // Only valid when target is a split — append as last child.
      const target = findNodeById(layout, drop.targetId);
      if (!target || target.kind !== "split") return layout;
      return moveNode(layout, sourceId, target.id, target.children.length);
    }
    // before/after: target must have a parent split; insert as sibling.
    const parentRec = findParentOf(layout, drop.targetId);
    if (!parentRec) return layout;
    const insertIndex =
      drop.position === "after" ? parentRec.index + 1 : parentRec.index;
    return moveNode(layout, sourceId, parentRec.parent.id, insertIndex);
  }

  return layout;
}

function findActiveStackId(layout: PanelLayout): string | undefined {
  // Walks the tree and returns the id of the first stack whose
  // `active` tab is non-empty. The "current active stack" from a user
  // perspective isn't tracked explicitly — we approximate as "the
  // first stack that still shows a tab". Works fine for the common
  // single-split layouts and degrades to arbitrary choice otherwise.
  if (layout.kind === "stack") {
    return layout.active && layout.tabs.includes(layout.active)
      ? layout.id
      : undefined;
  }
  for (const child of layout.children) {
    const hit = findActiveStackId(child);
    if (hit) return hit;
  }
  return undefined;
}
