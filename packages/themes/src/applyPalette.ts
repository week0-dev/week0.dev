// Apply a palette to the live DOM. Sets the `[data-palette]` attribute
// on `<html>` + installs the palette's CSS custom-property block so any
// downstream `var(--palette-*)` / `var(--color-*)` reference picks up
// the new value. Also writes a matching `.light` / `.dark` class on
// `<html>` so legacy consumers that gate on it (and `color-scheme`)
// stay coherent.
//
// This is the only DOM side-effect the themes package performs. It's
// deliberately decoupled from any Solid signal - callers (ThemeToggle,
// ThemePicker, Storybook decorator) hold their own state and call this
// imperatively.

import { findBuiltinTheme } from "./catalog";
import type { Palette, Theme, ThemeKind } from "./types";
import { PALETTE_ROLES, roleToCssVarName } from "./types";

const STYLE_ELEMENT_ID = "__learnrobotics-palette-vars__";

function ensureStyleElement(): HTMLStyleElement {
  const existing = document.getElementById(
    STYLE_ELEMENT_ID,
  ) as HTMLStyleElement | null;
  if (existing) return existing;
  const el = document.createElement("style");
  el.id = STYLE_ELEMENT_ID;
  document.head.appendChild(el);
  return el;
}

function renderPaletteBlock(id: string, palette: Palette): string {
  const lines: string[] = [];
  lines.push(`:root[data-palette="${id}"] {`);
  for (const role of PALETTE_ROLES) {
    lines.push(`  ${roleToCssVarName(role)}: ${palette[role]};`);
  }
  lines.push("}");
  return lines.join("\n");
}

function classForKind(kind: ThemeKind): "light" | "dark" {
  // Treat high-contrast light/dark same as their counterparts for the
  // class gate - downstream `.dark` selectors shouldn't care about HC.
  return kind === "light" ? "light" : "dark";
}

/** Apply a theme by reference (allows applying a custom theme not in the
 *  built-in catalog). Idempotent - re-applying the same theme is a no-op. */
export function applyPaletteTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  const current = html.getAttribute("data-palette");
  const style = ensureStyleElement();
  const block = renderPaletteBlock(theme.meta.id, theme.palette);
  if (!style.textContent?.includes(`data-palette="${theme.meta.id}"`)) {
    style.textContent = (style.textContent ?? "") + "\n" + block;
  }
  if (current !== theme.meta.id) {
    html.setAttribute("data-palette", theme.meta.id);
  }
  const klass = classForKind(theme.meta.kind);
  html.classList.toggle("dark", klass === "dark");
  html.classList.toggle("light", klass === "light");
}

/** Apply a theme by id (looks up the built-in catalog). Returns false if
 *  the id isn't a known built-in; callers with custom themes should use
 *  `applyPaletteTheme` directly. */
export function applyPalette(id: string): boolean {
  const theme = findBuiltinTheme(id);
  if (!theme) return false;
  applyPaletteTheme(theme);
  return true;
}
