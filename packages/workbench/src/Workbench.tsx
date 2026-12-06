import { createMemo, createSignal } from "solid-js";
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
  findStackById,
  findStackContainingTab,
  focusTab,
  insertTab,
  normalizeLayout,
  removeTab,
} from "./tree";
import { LayoutNode } from "./LayoutNode";

export type WorkbenchProps = {
  readonly layout: PanelLayout;
  readonly registry: PanelRegistry;
  readonly onLayoutChange?: (next: PanelLayout) => void;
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

  const emit = (next: PanelLayout) => {
    if (props.onLayoutChange) props.onLayoutChange(next);
  };

  const handleDragEnd = (event: DragEvent) => {
    const drop = activeDrop();
    const data = event.draggable.data as
      | { sourceStackId?: string; tabId?: string }
      | undefined;
    if (!drop || !data?.sourceStackId || !data?.tabId) {
      console.log("[Workbench] tab-drag cancelled", {
        tabId: data?.tabId,
        sourceStackId: data?.sourceStackId,
      });
      setActiveDrop(null);
      return;
    }
    const next = applyDrop(props.layout, data.sourceStackId, data.tabId, {
      stackId: drop.stackId,
      zone: drop.zone,
    });
    console.log("[Workbench] tab-drop", {
      tabId: data.tabId,
      sourceStackId: data.sourceStackId,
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
      }}
    >
      <DragDropProvider onDragEnd={handleDragEnd}>
        <DragDropSensors />
        <div
          data-testid="wb-root"
          class="relative flex h-full min-h-0 w-full min-w-0"
        >
          <LayoutNode node={props.layout} />
        </div>
        <DragOverlay>
          {(active) => {
            const data = (active?.data ?? {}) as { tabId?: string };
            const raw = data.tabId
              ? mergedRegistry()[data.tabId]?.title
              : undefined;
            const title =
              (typeof raw === "function" ? (raw as () => string)() : raw) ??
              data.tabId ??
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
