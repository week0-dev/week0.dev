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

    // Snapshot everything the drag math depends on so a mismatch is
    // easy to spot in the console.
    //  - `sizeSum` ≠ 100 → sizes aren't percentages (persist bug).
    //  - `rect.width` ≠ visual width of the split → CSS transform, zoom,
    //    or fractional-pixel oddity. `scrollbarsReserved` compares the
    //    content-box inner width via `clientWidth` against the rect.
    //  - `measuredChildren` sums each child's actual DOM width so we
    //    can tell whether flex is honoring the sizes or scaling them.
    const sizeSum = startSizes.reduce((a, b) => a + b, 0);
    const childEls = groupEl.querySelectorAll<HTMLElement>(
      ":scope > [data-panel-id]",
    );
    const measuredChildren = Array.from(childEls).map((el) => ({
      panelId: el.dataset.panelId,
      width: Math.round(el.getBoundingClientRect().width),
    }));
    console.log("[Split] pointerdown", {
      splitId: props.node.id,
      direction: props.node.direction,
      handleIndex,
      startSizes: startSizes.map((s) => Math.round(s * 100) / 100),
      sizeSum: Math.round(sizeSum * 100) / 100,
      totalPx: Math.round(totalPx),
      scrollbarsReserved: Math.round(totalPx - groupEl.clientWidth),
      measuredChildren,
      cssTransform: getComputedStyle(groupEl).transform,
      viewportInnerWidth: window.innerWidth,
    });

    const sizeSumAtStart = startSizes.reduce((a, b) => a + b, 0);
    const onMove = (e: PointerEvent) => {
      const currentAxis = isHorizontal() ? e.clientX : e.clientY;
      const mouseDeltaPx = currentAxis - startAxis;
      const deltaPct = (mouseDeltaPx / totalPx) * 100;

      // Clamp so neither neighbor shrinks below MIN_PCT. The pair (left,
      // right) always sums to the same total it started with, so the rest
      // of the sizes array can stay untouched.
      const maxShrinkLeft = startSizes[leftIdx] - MIN_PCT;
      const maxShrinkRight = startSizes[rightIdx] - MIN_PCT;
      const clamped = Math.max(
        -maxShrinkLeft,
        Math.min(maxShrinkRight, deltaPct),
      );

      const next = startSizes.slice();
      next[leftIdx] = startSizes[leftIdx] + clamped;
      next[rightIdx] = startSizes[rightIdx] - clamped;
      setLiveSizes(next);

      // One log per frame while dragging. Shows whether (a) `deltaPct`
      // matches the pixel delta given the split width, (b) sizes sum
      // to ~100 (we assume percentages). If deltaPct is 2× what it
      // should be, totalPx is half what it should be — usually a
      // getBoundingClientRect vs clientX mismatch (CSS transform,
      // devicePixelRatio, scrollbar reserve).
      console.log("[Split] move", {
        splitId: props.node.id,
        handleIndex,
        mouseDeltaPx: Math.round(mouseDeltaPx),
        totalPx: Math.round(totalPx),
        deltaPct: Math.round(deltaPct * 100) / 100,
        clampedPct: Math.round(clamped * 100) / 100,
        sizeSumAtStart: Math.round(sizeSumAtStart * 10) / 10,
      });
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
