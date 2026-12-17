// Helpers callers use to wire the themes catalog into a live Monaco
// instance. `registerAllThemes` calls `defineTheme` for every built-in
// (and any custom themes passed in) at Monaco mount time;
// `paletteIdForEffective` maps a light/dark preference back to the
// user's favorite palette id, fallback-safe.

import type * as MonacoType from "monaco-editor";
import { builtinThemes, findBuiltinTheme } from "./catalog";
import { buildMonacoTheme } from "./emitters/monaco";
import type { Theme } from "./types";

export function registerAllThemes(
  monaco: typeof MonacoType,
  customs: readonly Theme[] = [],
): void {
  for (const theme of builtinThemes()) {
    monaco.editor.defineTheme(theme.meta.id, buildMonacoTheme(theme) as never);
  }
  for (const theme of customs) {
    monaco.editor.defineTheme(theme.meta.id, buildMonacoTheme(theme) as never);
  }
}

const DEFAULT_PALETTE_ID: Record<"light" | "dark", string> = {
  light: "learnrobotics-light",
  dark: "learnrobotics-dark",
};

export function defaultPaletteIdForKind(kind: "light" | "dark"): string {
  const preferred = DEFAULT_PALETTE_ID[kind];
  if (findBuiltinTheme(preferred)) return preferred;
  // Preferred default missing (e.g. JSON renamed) - pick any theme of
  // the right kind so SSR doesn't crash.
  const match = builtinThemes().find((t) => t.meta.kind === kind);
  return match?.meta.id ?? builtinThemes()[0]!.meta.id;
}

/**
 * Resolve the palette id to apply given the user's chosen mode and
 * their favorite palettes. `effectiveKind` is the final light/dark
 * decision (caller already resolved system preference if needed).
 */
export function resolvePaletteId(args: {
  favoriteLight: string | null;
  favoriteDark: string | null;
  effectiveKind: "light" | "dark";
  customs?: readonly Theme[];
}): string {
  const inCatalog = (id: string) =>
    Boolean(findBuiltinTheme(id)) ||
    Boolean(args.customs?.some((t) => t.meta.id === id));

  const fav =
    args.effectiveKind === "light" ? args.favoriteLight : args.favoriteDark;
  if (fav && inCatalog(fav)) return fav;
  return defaultPaletteIdForKind(args.effectiveKind);
}
