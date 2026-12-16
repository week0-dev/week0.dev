import { createSignal, onCleanup, onMount, Show, type JSX } from "solid-js";
import { isServer } from "solid-js/web";

export type DeferProps = {
  /** IntersectionObserver `rootMargin`. Defaults to "200px" so children
   * mount just before they scroll into the viewport. */
  rootMargin?: string;
  /** Minimum height reserved for the sentinel while children are
   * pending. Lets the author avoid a cumulative-layout-shift when the
   * deferred content paints. */
  minHeight?: string | number;
  /** Rendered client-side while waiting for the IntersectionObserver
   * callback. Defaults to a zero-height sentinel. */
  fallback?: JSX.Element;
  children: JSX.Element;
};

/**
 * Viewport-gated render boundary. SSR renders children immediately so
 * crawlers / `/llms.txt` / markdown projection see real content. On the
 * client, renders a sentinel; mounts children after `IntersectionObserver`
 * fires (or immediately when `IntersectionObserver` is unavailable).
 */
export function Defer(props: DeferProps) {
  if (isServer) {
    return <>{props.children}</>;
  }

  const [visible, setVisible] = createSignal(false);
  let sentinel: HTMLDivElement | undefined;

  onMount(() => {
    if (!sentinel) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const el = sentinel;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            return;
          }
        }
      },
      { rootMargin: props.rootMargin ?? "200px" },
    );
    observer.observe(el);
    onCleanup(() => observer.disconnect());
  });

  const style = () => {
    const h = props.minHeight;
    if (h === undefined) return undefined;
    return { "min-height": typeof h === "number" ? `${h}px` : h };
  };

  return (
    <Show
      when={visible()}
      fallback={
        <div ref={sentinel} style={style()}>
          {props.fallback}
        </div>
      }
    >
      {props.children}
    </Show>
  );
}
