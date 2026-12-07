import type { PanelLayout } from "./types";
import {
  collectStackIds,
  findStackById,
  findStackContainingTab,
  focusTab,
  insertTab,
} from "./tree";

/**
 * Reserved panel id for the built-in Layout tab. Consumers can import
 * this constant to open or close the tab imperatively from outside the
 * workbench context (e.g. a toolbar button that lives above the mount
 * site and owns the layout signal directly).
 */
export const WORKBENCH_LAYOUT_PANEL_ID = "workbench:layout";

/**
 * "Open or focus" for the built-in Layout tab. Pure: takes a layout,
 * returns the next layout with the Layout tab present and active.
 *
 * Exists because the toolbar in `CodeWorkbenchShell` lives *outside*
 * `<Workbench>` and can't call `useWorkbench().openPanel` directly.
 * The shell owns the layout signal via `createPersistedLayout`, so it
 * passes `layout()` in and writes the result back with `setLayout`.
 */
export function openLayoutPanel(layout: PanelLayout): PanelLayout {
  if (findStackContainingTab(layout, WORKBENCH_LAYOUT_PANEL_ID)) {
    return focusTab(layout, WORKBENCH_LAYOUT_PANEL_ID);
  }
  const target = pickDefaultStackId(layout);
  if (!target) return layout;
  const targetStack = findStackById(layout, target);
  const index = targetStack ? targetStack.tabs.length : 0;
  return insertTab(layout, target, WORKBENCH_LAYOUT_PANEL_ID, index, {
    activate: true,
  });
}

function pickDefaultStackId(layout: PanelLayout): string | undefined {
  const stackIds = collectStackIds(layout);
  if (stackIds.length === 0) return undefined;
  const active = findActiveStackId(layout);
  return active ?? stackIds[0];
}

function findActiveStackId(layout: PanelLayout): string | undefined {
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
