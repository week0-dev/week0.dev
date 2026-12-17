import {
  createEffect,
  createSignal,
  onCleanup,
  onMount,
  type JSX,
} from "solid-js";
import { isServer, render as solidRender } from "solid-js/web";
import tippy, { type Instance, type Placement } from "tippy.js";
import "tippy.js/dist/tippy.css";

export type HintProps = {
  children: (ref: (el: HTMLElement) => void) => JSX.Element;
  content: () => JSX.Element;
  /** Reactive predicate. The hint fires the first time this flips true;
   *  subsequent flips are ignored (one-shot). */
  when: () => boolean;
  /** Milliseconds to keep the hint visible before auto-hide. Default 10_000. */
  durationMs?: number;
  placement?: Placement;
  /** Called once after the hint has been shown (fires on auto-hide or unmount). */
  onSeen?: () => void;
};

/** One-shot attention hint anchored to a trigger element. Reacts to
 *  `when()` - fires the first time the predicate is true after mount.
 *  Backed by tippy.js so it flips/shifts to stay in-viewport. */
export function Hint(props: HintProps) {
  const [el, setEl] = createSignal<HTMLElement>();
  let fired = false;
  let instance: Instance | null = null;
  let contentEl: HTMLDivElement | null = null;
  let disposeContent: (() => void) | null = null;
  let hideTimer: number | null = null;
  let seenFired = false;

  const fireSeen = () => {
    if (seenFired) return;
    seenFired = true;
    props.onSeen?.();
  };

  const ensureInstance = (target: HTMLElement): Instance => {
    if (instance) return instance;
    contentEl = document.createElement("div");
    contentEl.className =
      "rounded border border-app-border bg-background px-3 py-2 text-left text-xs leading-snug text-primary shadow-lg max-w-xs";
    disposeContent = solidRender(() => props.content(), contentEl);

    instance = tippy(target, {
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
    return instance;
  };

  onMount(() => {
    if (isServer) return;
    createEffect(() => {
      const show = props.when();
      const target = el();
      if (!show || !target || fired) return;
      fired = true;
      const i = ensureInstance(target);
      i.show();
      hideTimer = window.setTimeout(() => {
        i.hide();
        fireSeen();
      }, props.durationMs ?? 10_000);
    });
  });

  onCleanup(() => {
    if (hideTimer !== null) window.clearTimeout(hideTimer);
    fireSeen();
    instance?.destroy();
    disposeContent?.();
  });

  return <>{props.children(setEl)}</>;
}
