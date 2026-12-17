// A reactive handle to whichever theme is currently applied. Observes
// `document.documentElement[data-palette]` via MutationObserver so
// consumers never re-implement the ad-hoc watch-and-reread pattern.
//
// Secondary consumers (Chart.js, canvas, SVG) also need concrete hex
// values - `resolveCssVar` is the escape hatch for any utility CSS var
// (legacy `--color-*` or new `--palette-*`).

import { onCleanup, createSignal, type Accessor } from "solid-js";
import { findBuiltinTheme, builtinThemes } from "./catalog";
import type { Palette, Theme, ThemeMeta } from "./types";

export type ActiveTheme = {
  id: string;
  meta: ThemeMeta;
  palette: Palette;
  /** Read any CSS variable by name (with the leading --) against the
   *  live `<html>` computed style. Caller is responsible for the probe
   *  lifetime - the result is a snapshot. */
  resolveCssVar(name: string): string;
};

function resolveCssVar(name: string): string {
  if (typeof document === "undefined") return "";
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  probe.style.display = "none";
  document.body.appendChild(probe);
  const value = getComputedStyle(probe).color;
  probe.remove();
  return value;
}

function themeFromDom(): Theme {
  if (typeof document === "undefined") {
    return builtinThemes()[0]!;
  }
  const id = document.documentElement.getAttribute("data-palette");
  if (id) {
    const match = findBuiltinTheme(id);
    if (match) return match;
  }
  // Fall through: pick the first light or dark depending on the
  // `.dark` / `.light` class. Keeps Storybook + SSR previews coherent.
  const isDark = document.documentElement.classList.contains("dark");
  const themes = builtinThemes();
  const defaults = themes.filter(
    (t) => t.meta.kind === (isDark ? "dark" : "light"),
  );
  return defaults[0] ?? themes[0]!;
}

function toActive(theme: Theme): ActiveTheme {
  return {
    id: theme.meta.id,
    meta: theme.meta,
    palette: theme.palette,
    resolveCssVar,
  };
}

/**
 * Reactive accessor returning the currently-applied `ActiveTheme`.
 * Watches `<html>[data-palette]` and the `.dark`/`.light` class. When
 * either changes, the signal updates - Solid's `createEffect` / JSX
 * references re-run automatically.
 *
 * Disposes its MutationObserver + matchMedia listener on Solid's
 * `onCleanup`, so each component instantiating this is leak-free.
 */
export function createThemeSignal(): Accessor<ActiveTheme> {
  const [theme, setTheme] = createSignal<ActiveTheme>(toActive(themeFromDom()));

  if (typeof document === "undefined") {
    return theme;
  }

  const update = () => setTheme(toActive(themeFromDom()));

  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-palette", "class"],
  });

  let mediaCleanup: (() => void) | null = null;
  if (typeof window !== "undefined" && window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = () => {
      // Only matters if no explicit palette was chosen. Still cheap to
      // recompute - themeFromDom is pure reads.
      update();
    };
    mq.addEventListener("change", onMediaChange);
    mediaCleanup = () => mq.removeEventListener("change", onMediaChange);
  }

  onCleanup(() => {
    observer.disconnect();
    mediaCleanup?.();
  });

  return theme;
}
