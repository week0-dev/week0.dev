import type { Edge, PanelLayout, SplitNode, StackNode } from "./types";

let counter = 0;
export function makeId(prefix = "n"): string {
  counter += 1;
  return `${prefix}_${counter.toString(36)}`;
}

export function resetIdCounter(): void {
  counter = 0;
}

export function stack(
  tabs: readonly string[],
  active?: string,
  id?: string,
): StackNode {
  if (tabs.length === 0) {
    throw new Error("stack(): refusing to build an empty stack");
  }
  return {
    kind: "stack",
    id: id ?? makeId("stack"),
    tabs,
    active: active ?? tabs[0],
  };
}

export function split(
  direction: "horizontal" | "vertical",
  children: readonly PanelLayout[],
  sizes?: readonly number[],
  id?: string,
): SplitNode {
  if (children.length === 0) {
    throw new Error("split(): refusing to build a split with no children");
  }

  const resolved =
    sizes && sizes.length === children.length
      ? normalizeSizes(sizes)
      : evenSizes(children.length);

  return {
    kind: "split",
    id: id ?? makeId("split"),
    direction,
    children,
    sizes: resolved,
  };
}

function evenSizes(n: number): number[] {
  const s = 100 / n;
  return Array.from({ length: n }, () => s);
}

function normalizeSizes(sizes: readonly number[]): number[] {
  const total = sizes.reduce((a, b) => a + b, 0);

  if (total <= 0) return evenSizes(sizes.length);

  return sizes.map((s) => (s / total) * 100);
}

export function findStackById(
  layout: PanelLayout,
  stackId: string,
): StackNode | null {
  if (layout.kind === "stack") {
    return layout.id === stackId ? layout : null;
  }
  for (const child of layout.children) {
    const hit = findStackById(child, stackId);
    if (hit) return hit;
  }
  return null;
}

export function findStackContainingTab(
  layout: PanelLayout,
  tabId: string,
): StackNode | null {
  if (layout.kind === "stack") {
    return layout.tabs.includes(tabId) ? layout : null;
  }
  for (const child of layout.children) {
    const hit = findStackContainingTab(child, tabId);
    if (hit) return hit;
  }
  return null;
}

/** Map every stack in the tree. Returning the same reference skips rebuilds. */
function mapStacks(
  layout: PanelLayout,
  fn: (node: StackNode) => StackNode,
): PanelLayout {
  if (layout.kind === "stack") {
    const next = fn(layout);
    return next === layout ? layout : next;
  }
  const nextChildren = layout.children.map((c) => mapStacks(c, fn));
  const changed = nextChildren.some((c, i) => c !== layout.children[i]);
  return changed
    ? { ...layout, children: nextChildren as readonly PanelLayout[] }
    : layout;
}

export function removeTab(
  layout: PanelLayout,
  stackId: string,
  tabId: string,
): PanelLayout {
  return mapStacks(layout, (node) => {
    if (node.id !== stackId) return node;
    if (!node.tabs.includes(tabId)) return node;
    const tabs = node.tabs.filter((t) => t !== tabId);
    if (tabs.length === 0) {
      return { ...node, tabs, active: "" };
    }
    const active = node.active === tabId ? tabs[0] : node.active;
    return { ...node, tabs, active };
  });
}

export function insertTab(
  layout: PanelLayout,
  stackId: string,
  tabId: string,
  index: number,
  opts?: { activate?: boolean },
): PanelLayout {
  return mapStacks(layout, (node) => {
    if (node.id !== stackId) return node;
    if (node.tabs.includes(tabId)) return node;
    const clamped = Math.max(0, Math.min(index, node.tabs.length));
    const tabs = [
      ...node.tabs.slice(0, clamped),
      tabId,
      ...node.tabs.slice(clamped),
    ];
    const active = opts?.activate === false ? node.active : tabId;
    return { ...node, tabs, active };
  });
}

export function setActiveTab(
  layout: PanelLayout,
  stackId: string,
  tabId: string,
): PanelLayout {
  return mapStacks(layout, (node) => {
    if (node.id !== stackId) return node;
    if (!node.tabs.includes(tabId)) return node;
    if (node.active === tabId) return node;
    return { ...node, active: tabId };
  });
}

/**
 * Switch whichever stack currently owns `tabId` to show it. Returns the
 * input unchanged if the tab doesn't exist or is already active. Lets
 * callers steer focus without needing to know the parent stack's id
 * (e.g. "jump to Problems on new diagnostic", "replay focuses the editor
 * tab the author had open at this timestamp").
 */
export function focusTab(layout: PanelLayout, tabId: string): PanelLayout {
  const stack = findStackContainingTab(layout, tabId);
  if (!stack || stack.active === tabId) return layout;
  return setActiveTab(layout, stack.id, tabId);
}

/**
 * Replace the target stack with a new split that places the moving tab on
 * the requested side. Caller is responsible for also removing the tab from
 * its source stack (use `removeTab` then `splitStackWithTab`, then
 * `normalizeLayout`).
 */
export function splitStackWithTab(
  layout: PanelLayout,
  targetStackId: string,
  movingTabId: string,
  edge: Edge,
): PanelLayout {
  const target = findStackById(layout, targetStackId);
  if (!target) return layout;
  const direction: "horizontal" | "vertical" =
    edge === "left" || edge === "right" ? "horizontal" : "vertical";
  const newStack = stack([movingTabId], movingTabId);
  const children: PanelLayout[] =
    edge === "left" || edge === "top" ? [newStack, target] : [target, newStack];
  const newSplit = split(direction, children, [50, 50]);
  return replaceNode(layout, targetStackId, newSplit);
}

function replaceNode(
  layout: PanelLayout,
  id: string,
  replacement: PanelLayout,
): PanelLayout {
  if (layout.kind === "stack") {
    return layout.id === id ? replacement : layout;
  }
  if (layout.id === id) return replacement;
  const nextChildren = layout.children.map((c) =>
    replaceNode(c, id, replacement),
  );
  const changed = nextChildren.some((c, i) => c !== layout.children[i]);
  return changed
    ? { ...layout, children: nextChildren as readonly PanelLayout[] }
    : layout;
}

/**
 * Collapse empty stacks, flatten single-child splits, re-balance sizes, and
 * inline nested splits with the same direction. Idempotent.
 */
export function normalizeLayout(layout: PanelLayout): PanelLayout {
  if (layout.kind === "stack") {
    return layout;
  }

  const normalizedChildren = layout.children
    .map((c) => normalizeLayout(c))
    .filter((c) => !(c.kind === "stack" && c.tabs.length === 0));

  // Inline same-direction nested splits.
  const flat: PanelLayout[] = [];
  const flatSizes: number[] = [];
  normalizedChildren.forEach((child, i) => {
    const size = layout.sizes[i] ?? 100 / normalizedChildren.length;
    if (child.kind === "split" && child.direction === layout.direction) {
      const subTotal = child.sizes.reduce((a, b) => a + b, 0) || 1;
      child.children.forEach((grand, j) => {
        flat.push(grand);
        flatSizes.push((child.sizes[j] / subTotal) * size);
      });
    } else {
      flat.push(child);
      flatSizes.push(size);
    }
  });

  if (flat.length === 0) {
    // Entire split collapsed — surface an empty stack as a signal to caller.
    return stack([""]);
  }
  if (flat.length === 1) {
    return flat[0];
  }

  return {
    ...layout,
    children: flat,
    sizes: normalizeSizes(flatSizes),
  };
}

/**
 * Move a tab from one stack to a drop zone. Returns the next normalized
 * layout. Resolves the five outcomes documented in the phase 2 plan.
 */
export function applyDrop(
  layout: PanelLayout,
  sourceStackId: string,
  tabId: string,
  target: {
    stackId: string;
    zone:
      | { kind: "reorder"; index: number }
      | { kind: "center" }
      | { kind: "edge"; edge: Edge };
  },
): PanelLayout {
  // No-op: dragging a tab back onto its own stack's center is identity.
  if (target.zone.kind === "center" && sourceStackId === target.stackId) {
    return layout;
  }

  // Reorder within the same stack: translate to remove-then-insert, but keep
  // the index correct when the removed tab sits before the drop index.
  if (target.zone.kind === "reorder" && sourceStackId === target.stackId) {
    const srcStack = findStackById(layout, sourceStackId);
    if (!srcStack) return layout;
    const currentIndex = srcStack.tabs.indexOf(tabId);
    if (currentIndex === -1) return layout;
    let insertAt = target.zone.index;
    if (currentIndex < insertAt) insertAt -= 1;
    if (insertAt === currentIndex) return layout;
    const removed = removeTab(layout, sourceStackId, tabId);
    return normalizeLayout(insertTab(removed, sourceStackId, tabId, insertAt));
  }

  const removed = removeTab(layout, sourceStackId, tabId);

  if (target.zone.kind === "reorder") {
    return normalizeLayout(
      insertTab(removed, target.stackId, tabId, target.zone.index),
    );
  }

  if (target.zone.kind === "center") {
    const dest = findStackById(removed, target.stackId);
    const insertAt = dest ? dest.tabs.length : 0;
    return normalizeLayout(insertTab(removed, target.stackId, tabId, insertAt));
  }

  // Edge split.
  return normalizeLayout(
    splitStackWithTab(removed, target.stackId, tabId, target.zone.edge),
  );
}

/** Compute every stack id in a layout, for test introspection. */
export function collectStackIds(layout: PanelLayout): string[] {
  if (layout.kind === "stack") return [layout.id];
  return layout.children.flatMap(collectStackIds);
}

// --- Layout-tab DnD helpers ------------------------------------------------

/**
 * Return the node (split or stack) with the given id, or null. Unlike
 * `findStackById`, this matches splits too — needed by the Layout tab's
 * tree view so it can resolve drop targets that are splits.
 */
export function findNodeById(
  layout: PanelLayout,
  id: string,
): PanelLayout | null {
  if (layout.id === id) return layout;
  if (layout.kind === "stack") return null;
  for (const child of layout.children) {
    const hit = findNodeById(child, id);
    if (hit) return hit;
  }
  return null;
}

/**
 * Return the parent split (and index within its children array) that
 * holds `childId`. The root has no parent, so this returns null when
 * `childId` is the root or not found.
 */
export function findParentOf(
  layout: PanelLayout,
  childId: string,
): { parent: SplitNode; index: number } | null {
  if (layout.kind === "stack") return null;
  for (let i = 0; i < layout.children.length; i++) {
    const c = layout.children[i];
    if (c.id === childId) return { parent: layout, index: i };
    const deeper = findParentOf(c, childId);
    if (deeper) return deeper;
  }
  return null;
}

/**
 * True when `candidateId` is `ancestorId` or lives in its subtree.
 * Used to reject drag moves that would create a cycle (dropping a node
 * into itself or its own descendant).
 */
export function isDescendant(
  layout: PanelLayout,
  ancestorId: string,
  candidateId: string,
): boolean {
  const ancestor = findNodeById(layout, ancestorId);
  if (!ancestor) return false;
  return containsId(ancestor, candidateId);
}

function containsId(node: PanelLayout, id: string): boolean {
  if (node.id === id) return true;
  if (node.kind === "stack") return false;
  return node.children.some((c) => containsId(c, id));
}

/**
 * Move a split-or-stack subtree so it becomes the `targetIndex`th child
 * of the split identified by `targetParentId`. Returns the same
 * reference on a no-op (same slot) or illegal move (root, cycle, bad
 * target). Sizes are re-balanced to even — the Layout tab is a coarse
 * tool, and preserving pre-move proportions across reparents would
 * mis-attribute space; the resizer can fine-tune afterward.
 */
export function moveNode(
  layout: PanelLayout,
  sourceId: string,
  targetParentId: string,
  targetIndex: number,
): PanelLayout {
  if (sourceId === targetParentId) return layout;
  if (layout.id === sourceId) return layout;
  if (isDescendant(layout, sourceId, targetParentId)) return layout;

  const source = findNodeById(layout, sourceId);
  if (!source) return layout;
  const sourceParentRec = findParentOf(layout, sourceId);
  if (!sourceParentRec) return layout;
  const targetParent = findNodeById(layout, targetParentId);
  if (!targetParent || targetParent.kind !== "split") return layout;

  if (sourceParentRec.parent.id === targetParentId) {
    const siblings = sourceParentRec.parent.children;
    const srcIndex = sourceParentRec.index;
    let insertAt = Math.max(0, Math.min(targetIndex, siblings.length));
    // targetIndex is expressed pre-removal: drop AFTER current slot = +1.
    if (insertAt > srcIndex) insertAt -= 1;
    if (insertAt === srcIndex) return layout;
    const nextChildren = [...siblings];
    nextChildren.splice(srcIndex, 1);
    nextChildren.splice(insertAt, 0, source);
    const updated: SplitNode = {
      ...sourceParentRec.parent,
      children: nextChildren,
      sizes: evenSizes(nextChildren.length),
    };
    return normalizeLayout(replaceNode(layout, updated.id, updated));
  }

  const srcParentKids = [...sourceParentRec.parent.children];
  srcParentKids.splice(sourceParentRec.index, 1);
  const sourceParentUpdated: SplitNode = {
    ...sourceParentRec.parent,
    children: srcParentKids,
    sizes: evenSizes(Math.max(1, srcParentKids.length)),
  };
  let working = replaceNode(
    layout,
    sourceParentRec.parent.id,
    sourceParentUpdated,
  );

  const targetParentFresh = findNodeById(working, targetParentId);
  if (!targetParentFresh || targetParentFresh.kind !== "split") {
    return normalizeLayout(working);
  }
  const kids = [...targetParentFresh.children];
  const insertAt = Math.max(0, Math.min(targetIndex, kids.length));
  kids.splice(insertAt, 0, source);
  const updatedTarget: SplitNode = {
    ...targetParentFresh,
    children: kids,
    sizes: evenSizes(kids.length),
  };
  working = replaceNode(working, targetParentFresh.id, updatedTarget);
  return normalizeLayout(working);
}

/**
 * Move an individual tab to another stack (or reorder within its own
 * stack) by tab id. The source stack is inferred from the tab.
 * No-ops when the tab doesn't exist, the target stack doesn't exist,
 * or the effective destination equals the current slot.
 */
export function moveTabToStack(
  layout: PanelLayout,
  tabId: string,
  targetStackId: string,
  targetIndex: number,
): PanelLayout {
  const source = findStackContainingTab(layout, tabId);
  if (!source) return layout;
  const target = findStackById(layout, targetStackId);
  if (!target) return layout;

  let insertAt = targetIndex;
  if (source.id === targetStackId) {
    const srcIndex = source.tabs.indexOf(tabId);
    insertAt = Math.max(0, Math.min(targetIndex, source.tabs.length));
    if (insertAt > srcIndex) insertAt -= 1;
    if (insertAt === srcIndex) return layout;
  }
  const removed = removeTab(layout, source.id, tabId);
  return normalizeLayout(insertTab(removed, targetStackId, tabId, insertAt));
}
