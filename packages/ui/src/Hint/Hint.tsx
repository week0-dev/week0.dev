import { createSignal, onCleanup, onMount, type JSX } from "solid-js";
import { isServer, render as solidRender } from "solid-js/web";
import tippy, { type Instance, type Placement } from "tippy.js";
import "tippy.js/dist/tippy.css";

export type HintProps = {
  children: (ref: (el: HTMLElement) => void) => JSX.Element;
  content: () => JSX.Element;
  /** Whether the hint should show. Evaluated once on mount. */
  when: () => boolean;
  /** Milliseconds to keep the hint visible before auto-hide. Default 10_000. */
  durationMs?: number;
  placement?: Placement;
  /** Called once after the hint has been shown (fires on auto-hide or unmount). */
  onSeen?: () => void;
};

/** One-shot attention hint anchored to a trigger element. Shows programmatically
 * on mount when `when()` is true, auto-hides after `durationMs`. Backed by
 * tippy.js so it flips/shifts to stay in-viewport. */
export function Hint(props: HintProps) {
  const [el, setEl] = createSignal<HTMLElement>();

  onMount(() => {
    if (isServer) return;
    const target = el();
    if (!target) return;
    if (!props.when()) return;

    const contentEl = document.createElement("div");
    contentEl.className =
      "rounded border border-app-border bg-background px-3 py-2 text-left text-xs leading-snug text-primary shadow-lg max-w-xs";
    const dispose = solidRender(() => props.content(), contentEl);

    let seenFired = false;
    const fireSeen = () => {
      if (seenFired) return;
      seenFired = true;
      props.onSeen?.();
    };

    const instance: Instance = tippy(target, {
      content: contentEl,
      placement: props.placement ?? "bottom",
      offset: [0, 8],
      appendTo: () => document.body,
      trigger: "manual",
      hideOnClick: false,
      arrow: false,
      onCreate(i) {
        const box = i.popper.querySelector(".tippy-box") as HTMLElement | null;
        if (box) {
          box.style.background = "transparent";
          box.style.borderRadius = "0";
        }
        const content = i.popper.querySelector(
          ".tippy-content",
        ) as HTMLElement | null;
        if (content) content.style.padding = "0";
      },
      popperOptions: {
        modifiers: [
          { name: "flip", options: { padding: 8 } },
          { name: "preventOverflow", options: { padding: 8 } },
        ],
      },
    });

    instance.show();
    const timer = window.setTimeout(() => {
      instance.hide();
      fireSeen();
    }, props.durationMs ?? 10_000);

    onCleanup(() => {
      window.clearTimeout(timer);
      fireSeen();
      instance.destroy();
      dispose();
    });
  });

  return <>{props.children(setEl)}</>;
}
