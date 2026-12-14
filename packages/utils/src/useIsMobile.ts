import { createSignal, type Accessor } from "solid-js";
import { isServer } from "solid-js/web";

const DEFAULT_BREAKPOINT = 768;

let shared: { breakpoint: number; accessor: Accessor<boolean> } | null = null;

/**
 * Reactive viewport-is-mobile signal. First call wires a single
 * `matchMedia` listener on the window; subsequent calls share that
 * listener. The shared listener lives for the app's lifetime by
 * design — both the workbench shell and variant `rebuildLayout`
 * closures read the signal, and a global listener is cheaper than
 * per-component teardown.
 *
 * SSR-safe: returns a constant `() => false` during server render.
 */
export function useIsMobile(
  breakpoint = DEFAULT_BREAKPOINT,
): Accessor<boolean> {
  if (isServer || typeof window === "undefined") return () => false;

  if (shared) {
    if (shared.breakpoint !== breakpoint) {
      throw new Error(
        `useIsMobile already wired at ${shared.breakpoint}px; refusing to add a second listener at ${breakpoint}px.`,
      );
    }
    return shared.accessor;
  }

  const mql = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
  const [isMobile, setIsMobile] = createSignal(mql.matches);
  console.log("[useIsMobile] init", {
    breakpoint,
    initial: mql.matches ? "mobile" : "desktop",
    width: window.innerWidth,
  });
  mql.addEventListener("change", (e) => {
    console.log("[useIsMobile] change", {
      next: e.matches ? "mobile" : "desktop",
      width: window.innerWidth,
    });
    setIsMobile(e.matches);
  });
  shared = { breakpoint, accessor: isMobile };
  return isMobile;
}
