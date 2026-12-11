import { Show } from "solid-js";
import { useWorkbench } from "../context";
import { LayoutTree } from "./LayoutTree";

/**
 * Built-in Layout tab. Renders the current layout tree with drag-and-drop
 * reparent/reorder, plus a Reset button that invokes the consumer-provided
 * `rebuildLayout` from context. If `rebuildLayout` wasn't supplied, the
 * button is disabled with a tooltip.
 */
export function LayoutTab() {
  const ctx = useWorkbench();

  const onReset = () => {
    if (!ctx.rebuildLayout) return;
    ctx.applyLayout(ctx.rebuildLayout());
  };

  return (
    <div class="flex h-full min-h-0 w-full min-w-0 flex-col bg-background">
      <div class="flex shrink-0 items-center justify-between gap-2 border-b border-background-offset px-3 py-2">
        <span class="text-xs text-foreground-muted">
          Drag rows to reorder or reparent. Drop onto a split to nest, onto a
          stack to add a tab, or between rows to reorder.
        </span>
        <button
          type="button"
          data-testid="layout-tab-reset"
          onClick={onReset}
          disabled={!ctx.rebuildLayout}
          title={
            ctx.rebuildLayout
              ? "Reset to the default layout"
              : "No default layout provided"
          }
          class="inline-flex shrink-0 items-center gap-1.5 rounded border border-background-offset px-2 py-1 text-xs text-foreground-muted hover:bg-background-offset hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-foreground-muted"
        >
          Reset layout
        </button>
      </div>
      <div class="min-h-0 flex-1 overflow-auto">
        <LayoutTree root={ctx.layout()} />
      </div>
      <Show when={!ctx.rebuildLayout}>
        <div class="shrink-0 border-t border-background-offset px-3 py-1 text-xs text-foreground-subtle">
          No reset callback registered.
        </div>
      </Show>
    </div>
  );
}
