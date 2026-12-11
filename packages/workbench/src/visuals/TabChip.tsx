import { Show } from "solid-js";
import { createDraggable } from "@thisbeyond/solid-dnd";
import { useWorkbench } from "../context";

export type TabChipProps = {
  readonly tabId: string;
  readonly stackId: string;
  readonly active: boolean;
  readonly onActivate: () => void;
};

export function TabChip(props: TabChipProps) {
  const ctx = useWorkbench();
  const draggableId = `tab:${props.stackId}:${props.tabId}`;
  const draggable = createDraggable(draggableId, {
    sourceStackId: props.stackId,
    tabId: props.tabId,
  });

  const title = () => {
    const raw = ctx.registry()[props.tabId]?.title;
    if (raw === undefined) return props.tabId;
    return typeof raw === "function" ? raw() : raw;
  };
  const icon = () => ctx.registry()[props.tabId]?.icon;

  return (
    <button
      // @ts-expect-error — solid-dnd directive
      use:draggable
      type="button"
      role="tab"
      aria-selected={props.active}
      data-active={props.active}
      data-dragging={draggable.isActiveDraggable}
      data-tab-id={props.tabId}
      data-stack-id={props.stackId}
      onClick={(e) => {
        e.stopPropagation();
        props.onActivate();
      }}
      class="flex cursor-grab select-none items-center gap-1.5 whitespace-nowrap px-3 py-1 text-xs text-foreground-subtle transition-colors hover:bg-background-offset hover:text-foreground focus:outline-none focus-visible:ring-1 focus-visible:ring-interactive-focus data-[active=true]:border-b-2 data-[active=true]:border-accent-primary data-[active=true]:bg-background-offset data-[active=true]:text-foreground data-[dragging=true]:opacity-40"
      style={{ "touch-action": "none" }}
    >
      <Show when={icon()}>
        {(ic) => (
          <span class="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center">
            {ic()()}
          </span>
        )}
      </Show>
      <span>{title()}</span>
    </button>
  );
}
