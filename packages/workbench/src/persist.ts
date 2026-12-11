import {
  createEffect,
  createSignal,
  type Accessor,
  type Setter,
} from "solid-js";
import type { PanelLayout, SplitNode } from "./types";

/**
 * Walk the layout tree and renormalize each split's `sizes` so they sum
 * to 100. The drag math in `Split.tsx` treats sizes as percentages
 * (`deltaPct = mouseDelta / splitWidth * 100`); if sum isn't 100, the
 * effective movement ratio drifts: sum=50 produces 2× visible travel,
 * sum=200 produces 0.5×. Persisted layouts from earlier bugs or manual
 * edits can land outside the 100-sum invariant, so we fix it up on
 * load rather than assume cleanness. New code paths go through
 * `split()` which normalizes at construction time.
 */
function renormalizeLayoutSizes(layout: PanelLayout): PanelLayout {
  if (layout.kind === "stack") return layout;
  const splitLayout = layout as SplitNode;
  const fixedChildren = splitLayout.children.map(renormalizeLayoutSizes);
  const total = splitLayout.sizes.reduce((a, b) => a + b, 0);
  const needsNormalize =
    splitLayout.sizes.length !== splitLayout.children.length ||
    total <= 0 ||
    Math.abs(total - 100) > 0.5;
  const fixedSizes: readonly number[] = needsNormalize
    ? splitLayout.sizes.length === splitLayout.children.length && total > 0
      ? splitLayout.sizes.map((s) => (s / total) * 100)
      : Array.from(
          { length: splitLayout.children.length },
          () => 100 / splitLayout.children.length,
        )
    : splitLayout.sizes;
  const childrenChanged = fixedChildren.some(
    (c, i) => c !== splitLayout.children[i],
  );
  if (!needsNormalize && !childrenChanged) return layout;
  return {
    ...splitLayout,
    children: fixedChildren as readonly PanelLayout[],
    sizes: fixedSizes,
  };
}

/**
 * Opt-in localStorage-backed layout signal. Call `layout()` to read and
 * `setLayout(next)` to write; the latest value is persisted to the given
 * key. If the stored value is malformed, falls back to `initial`.
 */
export function createPersistedLayout(
  key: string,
  initial: PanelLayout,
): [Accessor<PanelLayout>, Setter<PanelLayout>] {
  const start = loadLayout(key) ?? initial;
  const [layout, setLayout] = createSignal<PanelLayout>(start);

  createEffect(() => {
    saveLayout(key, layout());
  });

  return [layout, setLayout];
}

function loadLayout(key: string): PanelLayout | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const normalized = renormalizeLayoutSizes(parsed as PanelLayout);
    console.log("[workbench.persist] loaded + normalized", {
      key,
      before: summarizeSizes(parsed as PanelLayout),
      after: summarizeSizes(normalized),
    });
    return normalized;
  } catch (err) {
    console.warn("[workbench.persist] load failed", { key, err });
    return null;
  }
}

/** Walk the tree and extract every split's `(id, sizes, sum)` for
 *  logging. Keeps the diagnostic payload bounded regardless of tree
 *  depth. */
function summarizeSizes(
  layout: PanelLayout,
): Array<{
  id: string;
  direction: string;
  sizes: readonly number[];
  sum: number;
}> {
  if (layout.kind === "stack") return [];
  const splitLayout = layout as SplitNode;
  const sum = splitLayout.sizes.reduce((a, b) => a + b, 0);
  const self = {
    id: splitLayout.id,
    direction: splitLayout.direction,
    sizes: splitLayout.sizes.map((s) => Math.round(s * 100) / 100),
    sum: Math.round(sum * 100) / 100,
  };
  return [self, ...splitLayout.children.flatMap(summarizeSizes)];
}

function saveLayout(key: string, layout: PanelLayout): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(layout));
  } catch {
    // quota / private mode — drop silently
  }
}
