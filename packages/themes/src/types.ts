// Palette roles - named semantic slots every surface in the app draws
// from. Downstream code imports role names (`editor.background`), never
// raw hex. Add a role by appending it here, giving every palette JSON
// a value for it, and surfacing a Tailwind `--color-*` alias in the
// web app's `@theme` block.
//
// Role ids use dots for grouping semantics. The CSS-variable form
// replaces dots with dashes (`editor.background` →
// `--palette-editor-background`) so they're valid identifiers.

export type PaletteRole =
  // Chrome - app-level, outside the editor rectangle.
  | "app.background"
  | "app.backgroundOffset"
  | "app.foreground"
  | "app.foregroundMuted"
  | "app.foregroundSubtle"
  | "app.border"
  | "accent.primary"
  | "accent.danger"
  // Interactive states - hover/active/focus/disabled for UI chrome.
  // Standard VS Code color-theme keys (list.*, focusBorder,
  // disabledForeground) so export round-trips cleanly.
  | "interactive.hoverBackground"
  | "interactive.activeBackground"
  | "interactive.focusBorder"
  | "interactive.disabledForeground"
  // Editor surface - inside Monaco.
  | "editor.background"
  | "editor.foreground"
  | "editor.selectionBackground"
  | "editor.lineHighlight"
  | "editor.cursorColor"
  // Editor chrome - gutter, indent guides, bracket match, find, scrollbar.
  // Monaco falls back to its own vs/vs-dark defaults if we don't carry
  // these, so themed editors look mismatched without them.
  | "editor.lineNumberForeground"
  | "editor.lineNumberActiveForeground"
  | "editor.indentGuideBackground"
  | "editor.indentGuideActiveBackground"
  | "editor.bracketMatchBackground"
  | "editor.bracketMatchBorder"
  | "editor.findMatchBackground"
  | "editor.findMatchHighlightBackground"
  | "editor.selectionHighlightBackground"
  | "editor.scrollbarSliderBackground"
  | "editor.scrollbarSliderHoverBackground"
  | "editor.scrollbarSliderActiveBackground"
  // Diagnostics - shared between the Problems panel chip and Monaco's
  // inline underline color.
  | "diagnostic.errorForeground"
  | "diagnostic.warningForeground"
  | "diagnostic.infoForeground"
  | "diagnostic.hintForeground"
  // Success - paints completion / correct-answer surfaces (lesson done
  // badges, quiz "correct" chips, progress bar done fill). Separate from
  // `infoForeground` because most popular themes use blue for info.
  | "diagnostic.successForeground"
  // Syntax tokens - shared between Monaco theme rules and Prism in
  // prose. Names match TextMate scope conventions where we could.
  | "token.keyword"
  | "token.string"
  | "token.number"
  | "token.comment"
  | "token.function"
  | "token.type"
  | "token.variable"
  | "token.operator";

export const PALETTE_ROLES: readonly PaletteRole[] = [
  "app.background",
  "app.backgroundOffset",
  "app.foreground",
  "app.foregroundMuted",
  "app.foregroundSubtle",
  "app.border",
  "accent.primary",
  "accent.danger",
  "interactive.hoverBackground",
  "interactive.activeBackground",
  "interactive.focusBorder",
  "interactive.disabledForeground",
  "editor.background",
  "editor.foreground",
  "editor.selectionBackground",
  "editor.lineHighlight",
  "editor.cursorColor",
  "editor.lineNumberForeground",
  "editor.lineNumberActiveForeground",
  "editor.indentGuideBackground",
  "editor.indentGuideActiveBackground",
  "editor.bracketMatchBackground",
  "editor.bracketMatchBorder",
  "editor.findMatchBackground",
  "editor.findMatchHighlightBackground",
  "editor.selectionHighlightBackground",
  "editor.scrollbarSliderBackground",
  "editor.scrollbarSliderHoverBackground",
  "editor.scrollbarSliderActiveBackground",
  "diagnostic.errorForeground",
  "diagnostic.warningForeground",
  "diagnostic.infoForeground",
  "diagnostic.hintForeground",
  "diagnostic.successForeground",
  "token.keyword",
  "token.string",
  "token.number",
  "token.comment",
  "token.function",
  "token.type",
  "token.variable",
  "token.operator",
] as const;

export type Palette = Record<PaletteRole, string>;

export type ThemeKind = "light" | "dark" | "high-contrast";

export type MonacoBase = "vs" | "vs-dark" | "hc-black" | "hc-light";

export type ThemeSource = "vscode" | "owner" | "community" | "custom";

export type ThemeMeta = {
  /** Stable id. For built-in themes = filename stem. For custom themes
   *  = a server-issued UUID. */
  id: string;
  /** Display name shown in the picker. */
  name: string;
  /** One-line tagline shown in the picker, above the code preview.
   *  Freeform - authors describe the theme ("Made by GitHub", "The
   *  default theme for week0.dev", etc.). Optional; swatches hide
   *  the slot when absent. */
  description?: string;
  kind: ThemeKind;
  monacoBase: MonacoBase;
  source: ThemeSource;
};

export type Theme = {
  meta: ThemeMeta;
  palette: Palette;
};

/** Role id → CSS-variable identifier form. Dots become dashes. */
export function roleToCssVarName(role: PaletteRole): string {
  return `--palette-${role.replace(/\./g, "-")}`;
}

/** The inverse of `roleToCssVarName`, used by the importer + tests. */
export function cssVarNameToRole(name: string): PaletteRole | null {
  if (!name.startsWith("--palette-")) return null;
  const tail = name.slice("--palette-".length);
  // Reverse: first dash after a known prefix becomes the dot.
  for (const role of PALETTE_ROLES) {
    if (role.replace(/\./g, "-") === tail) return role;
  }
  return null;
}
