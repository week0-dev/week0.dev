import { Show, type JSX } from "solid-js";
import { AiOutlineInfoCircle } from "solid-icons/ai/AiOutlineInfoCircle";
import { HoverCard } from "../HoverCard/HoverCard";

export function Info(props: {
  title?: string;
  children: JSX.Element;
  /**
   * `"superscript"` (default) smushes the icon to 0.5em with a baseline
   * nudge so it sits inside prose like a footnote marker. `"inline"` keeps
   * the icon at the surrounding text's font size — use when the trigger
   * stands on its own (legend hint, toolbar, etc.).
   */
  size?: "superscript" | "inline";
}) {
  const iconClass = () =>
    props.size === "inline"
      ? "inline h-[1em] w-[1em]"
      : "inline h-[0.7em] w-[0.7em] -translate-y-[0.25em]";
  return (
    <span class="not-prose inline-block align-baseline">
      <HoverCard
        content={() => (
          <>
            <Show when={props.title}>
              <span class="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-foreground-muted">
                {props.title}
              </span>
            </Show>
            <span class="block text-foreground-muted">{props.children}</span>
          </>
        )}
      >
        {(ref) => (
          <button
            ref={ref}
            type="button"
            aria-label={props.title ?? "More info"}
            class="align-baseline text-foreground-muted hover:text-foreground focus:text-foreground focus:outline-none"
          >
            <AiOutlineInfoCircle class={iconClass()} />
          </button>
        )}
      </HoverCard>
    </span>
  );
}
