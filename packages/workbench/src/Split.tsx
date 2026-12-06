import { For, Show, createMemo, createSignal } from "solid-js";
import type { PanelLayout, SplitNode } from "./types";
import { useWorkbench } from "./context";
import { LayoutNode } from "./LayoutNode";

export type SplitProps = {
  readonly node: SplitNode;
};

/**
 * Hand-rolled splitter. The tree's `sizes[]` is the only source of truth
 * for how to lay out children; one local signal mirrors them during an
 * active drag so pointermove re-renders don't thrash the persisted tree,
 * and pointerup commits the final values back through context.
 *
 * Math is deliberately simple — one bounding-rect snapshot at pointerdown,
 * subtraction per frame. We got here because the previous library-backed
 * version computed `deltaFlexGrow = deltaPX * 100 / sum(panel widths)` on
 * every move, and that denominator went wrong in both directions (2x and
 * 0.5x) depending on DOM state. Avoiding the ratio removes the whole
 * failure mode.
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

  // Local sizes mirror the tree's except during an active drag, where we
  // paint from `liveSizes` until pointerup commits. Null = not dragging,
  // read sizes straight from the tree.
  const [liveSizes, setLiveSizes] = createSignal<readonly number[] | null>(
    null,
  );

  const renderSizes = () => liveSizes() ?? props.node.sizes;

  // Keep `<For>` keyed on stable ids — identity-only tree edits (tab
  // switches in a descendant) don't cause children to unmount/remount.
  const childIds = createMemo(
    () => props.node.children.map((c) => c.id),
    [],
    {
      equals: (a, b) =>
        a.length === b.length && a.every((v, i) => v === b[i]),
    },
  );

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

    const onMove = (e: PointerEvent) => {
      const currentAxis = isHorizontal() ? e.clientX : e.clientY;
      const deltaPct = ((currentAxis - startAxis) / totalPx) * 100;

      // Clamp so neither neighbor shrinks below MIN_PCT. The pair (left,
      // right) always sums to the same total it started with, so the rest
      // of the sizes array can stay untouched.
      const maxShrinkLeft = startSizes[leftIdx] - MIN_PCT;
      const maxShrinkRight = startSizes[rightIdx] - MIN_PCT;
      const clamped = Math.max(-maxShrinkLeft, Math.min(maxShrinkRight, deltaPct));

      const next = startSizes.slice();
      next[leftIdx] = startSizes[leftIdx] + clamped;
      next[rightIdx] = startSizes[rightIdx] - clamped;
      setLiveSizes(next);
    };

    const onUp = (e: PointerEvent) => {
      target.releasePointerCapture(event.pointerId);
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
      target.removeEventListener("pointercancel", onUp);
      const final = liveSizes();
      setLiveSizes(null);
      if (final) {
        console.log("[Split] resize commit", {
          splitId: props.node.id,
          direction: props.node.direction,
          handleIndex,
          before: startSizes.map((n) => Math.round(n * 10) / 10),
          after: final.map((n) => Math.round(n * 10) / 10),
          type: e.type,
        });
        ctx.applyLayout(
          setSizesInTree(ctx.layout(), props.node.id, final),
        );
      }
    };

    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
    target.addEventListener("pointercancel", onUp);
  };

  return (
    <div
      ref={groupEl}
      class="relative flex h-full min-h-0 w-full min-w-0 flex-1"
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
                  "flex-shrink": "1",
                  "flex-basis": "0",
                }}
              >
                <LayoutNode node={childById(id)} />
              </div>
              <Show when={i() < childIds().length - 1}>
                <div
                  data-panel-resize-handle
                  data-direction={isHorizontal() ? "horizontal" : "vertical"}
                  onPointerDown={(e) => onHandlePointerDown(i(), e)}
                  class="shrink-0 select-none bg-background-offset transition-colors hover:bg-accent-primary"
                  style={{
                    [isHorizontal() ? "width" : "height"]: "6px",
                    cursor: isHorizontal() ? "col-resize" : "row-resize",
                    "touch-action": "none",
                  }}
                />
              </Show>
            </>
          );
        }}
      </For>
    </div>
  );
}
