import { For, Show, createMemo, createSignal } from "solid-js";
import type { PanelLayout, SplitNode } from "../types";
import { useWorkbench } from "../context";
import { LayoutNode } from "./LayoutNode";

export type SplitProps = {
  readonly node: SplitNode;
};

/**
 * The tree's `sizes[]` holds each child's percent of the group along
 * the split's axis, summing to 100. During a drag we mirror them in a
 * local signal so we don't thrash the persisted tree per pointermove;
 * pointerup commits the final values through context.
 *
 * Children are laid out with `flex-shrink: 0 flex-basis: 0 flex-grow:
 * pct` - with shrink disabled and basis zero, each child's final size
 * is exactly `(grow / sum) × available_px`. Content inside a panel is
 * free to render whatever intrinsic size it wants; the child wrapper's
 * `overflow-hidden min-w-0 min-h-0` clips it there, so no
 * min-content demand ever bubbles up to the group. The group's own
 * size is set by its parent (via a `FullWidthWorkbench` or
 * `EmbeddedWorkbench` wrapper that provides a definite ancestor
 * ceiling). Together that means the group can never swell past its
 * flex share.
 */

const MIN_PCT = 5;

function setSizesInTree(
  layout: PanelLayout,
  splitId: string,
  nextSizes: readonly number[],
): PanelLayout {
  if (layout.kind === "stack") return layout;
  if (layout.id === splitId) {
    return { ...layout, sizes: nextSizes };
  }
  const nextChildren = layout.children.map((c) =>
    setSizesInTree(c, splitId, nextSizes),
  );
  const changed = nextChildren.some((c, i) => c !== layout.children[i]);
  return changed
    ? { ...layout, children: nextChildren as readonly PanelLayout[] }
    : layout;
}

export function Split(props: SplitProps) {
  const ctx = useWorkbench();
  const isHorizontal = () => props.node.direction === "horizontal";

  // Local sizes mirror the tree's except during an active drag, where
  // we paint from `liveSizes` until pointerup commits.
  const [liveSizes, setLiveSizes] = createSignal<readonly number[] | null>(
    null,
  );

  const renderSizes = () => liveSizes() ?? props.node.sizes;

  // Keep `<For>` keyed on stable ids - identity-only tree edits (tab
  // switches in a descendant) don't cause children to unmount/remount.
  const childIds = createMemo(() => props.node.children.map((c) => c.id), [], {
    equals: (a, b) => a.length === b.length && a.every((v, i) => v === b[i]),
  });

  const childById = (id: string): PanelLayout => {
    const hit = props.node.children.find((c) => c.id === id);
    if (!hit) throw new Error(`Split: no child with id ${id}`);
    return hit;
  };

  let groupEl: HTMLDivElement | undefined;

  const onHandlePointerDown = (handleIndex: number, event: PointerEvent) => {
    if (!groupEl) return;
    event.preventDefault();
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);

    const rect = groupEl.getBoundingClientRect();
    const totalPx = isHorizontal() ? rect.width : rect.height;
    if (totalPx <= 0) return;

    const startAxis = isHorizontal() ? event.clientX : event.clientY;
    const startSizes = props.node.sizes.slice();
    const leftIdx = handleIndex;
    const rightIdx = handleIndex + 1;
    const startLeft = startSizes[leftIdx];
    const startRight = startSizes[rightIdx];
    if (startLeft === undefined || startRight === undefined) return;

    const onMove = (e: PointerEvent) => {
      const currentAxis = isHorizontal() ? e.clientX : e.clientY;
      const deltaPct = ((currentAxis - startAxis) / totalPx) * 100;

      // Clamp so neither neighbor shrinks below MIN_PCT. The pair
      // (left, right) always sums to its starting total; other entries
      // in the sizes array stay untouched.
      const maxShrinkLeft = startLeft - MIN_PCT;
      const maxShrinkRight = startRight - MIN_PCT;
      const clamped = Math.max(
        -maxShrinkLeft,
        Math.min(maxShrinkRight, deltaPct),
      );

      const next = startSizes.slice();
      next[leftIdx] = startLeft + clamped;
      next[rightIdx] = startRight - clamped;
      setLiveSizes(next);
    };

    const onUp = () => {
      target.releasePointerCapture(event.pointerId);
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
      target.removeEventListener("pointercancel", onUp);
      const final = liveSizes();
      setLiveSizes(null);
      if (final) {
        ctx.applyLayout(setSizesInTree(ctx.layout(), props.node.id, final));
      }
    };

    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
    target.addEventListener("pointercancel", onUp);
  };

  return (
    <div
      ref={groupEl}
      class="relative flex h-full min-h-0 w-full min-w-0 flex-1 overflow-hidden"
      style={{ "flex-direction": isHorizontal() ? "row" : "column" }}
    >
      <For each={childIds()}>
        {(id, i) => {
          const sizeOf = () => {
            const sizes = renderSizes();
            return sizes[i()] ?? 100 / childIds().length;
          };
          return (
            <>
              <div
                data-panel-id={id}
                class="relative flex min-h-0 min-w-0 overflow-hidden"
                style={{
                  "flex-grow": sizeOf().toString(),
                  // Shrink disabled with basis 0 → child's final size
                  // is exactly `(grow / sum) × available_px`. Content
                  // overflow is clipped by `overflow-hidden`, never
                  // bubbling up as a min-content demand on the group.
                  "flex-shrink": "0",
                  "flex-basis": "0",
                }}
              >
                <LayoutNode node={childById(id)} />
              </div>
              <Show when={i() < childIds().length - 1}>
                <div
                  data-panel-resize-handle
                  data-direction={isHorizontal() ? "horizontal" : "vertical"}
                  class="relative shrink-0 select-none bg-background-offset transition-colors hover:bg-accent-primary"
                  style={{
                    [isHorizontal() ? "width" : "height"]: "6px",
                    cursor: isHorizontal() ? "col-resize" : "row-resize",
                  }}
                >
                  <div
                    onPointerDown={(e) => onHandlePointerDown(i(), e)}
                    class="absolute"
                    style={{
                      [isHorizontal() ? "top" : "left"]: "0",
                      [isHorizontal() ? "bottom" : "right"]: "0",
                      [isHorizontal() ? "left" : "top"]: "-8px",
                      [isHorizontal() ? "right" : "bottom"]: "-8px",
                      "touch-action": "none",
                    }}
                  />
                </div>
              </Show>
            </>
          );
        }}
      </For>
    </div>
  );
}
