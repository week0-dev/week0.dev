// Emit the `:root[data-palette="<id>"] { ... }` CSS block for a theme.
// The web app's `styles.css` wraps every palette's output in this
// attribute selector so swapping `<html data-palette>` is the only DOM
// touch needed to switch themes.

import type { Palette, Theme } from "../types";
import { PALETTE_ROLES, roleToCssVarName } from "../types";

export function buildCssVars(palette: Palette): string {
  const lines: string[] = [];
  for (const role of PALETTE_ROLES) {
    lines.push(`  ${roleToCssVarName(role)}: ${palette[role]};`);
  }
  return lines.join("\n");
}

export function buildCssVarsBlock(theme: Theme): string {
  return `:root[data-palette="${theme.meta.id}"] {\n${buildCssVars(theme.palette)}\n}`;
}

/** Concatenate every theme's block, suitable for a static stylesheet
 *  the app imports at startup (so hydration doesn't paint the wrong
 *  colors before `applyPalette` runs for the saved preference). */
export function buildCatalogStylesheet(themes: readonly Theme[]): string {
  return themes.map(buildCssVarsBlock).join("\n\n");
}

/** Emit the base-layer palette rules that take effect when `<html>` has
 *  no `[data-palette]` attribute (i.e. the user hasn't picked a favorite
 *  or set an explicit light/dark mode yet). The `light` palette drives
 *  the default; the `dark` palette overrides inside a
 *  `prefers-color-scheme: dark` media query so CSS swaps at paint time
 *  without JS. Also sets `color-scheme` so native widgets and scrollbars
 *  track the right mode.
 *
 *  Emitted at build time so the two learnrobotics palettes stay in sync
 *  with their JSONs - see `packages/themes/src/vite/base-layer-plugin.ts`
 *  (or wherever the consumer calls this). */
export function buildBaseLayer(light: Theme, dark: Theme): string {
  return [
    `:root:not([data-palette]) {`,
    `  color-scheme: light dark;`,
    buildCssVars(light.palette),
    `}`,
    `@media (prefers-color-scheme: dark) {`,
    `  :root:not([data-palette]) {`,
    `    color-scheme: dark;`,
    buildCssVars(dark.palette)
      .split("\n")
      .map((line) => (line ? "  " + line : line))
      .join("\n"),
    `  }`,
    `}`,
  ].join("\n");
}
