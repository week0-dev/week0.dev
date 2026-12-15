import { Show } from "solid-js";

export function TabFocusIndicator(props: { enabled: boolean }) {
  return (
    <Show when={props.enabled}>
      <span
        class="flex items-center gap-1.5 text-[11px] text-accent-primary"
        aria-live="polite"
      >
        <span
          aria-hidden="true"
          class="inline-block h-1.5 w-1.5 rounded-full bg-accent-primary"
        />
        Tab moves focus
      </span>
    </Show>
  );
}
