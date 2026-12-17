// Bidirectional mapping between our `PaletteRole` names and VS Code's
// `color-theme.json` `colors.*` key names. Shared source of truth so the
// importer (VS Code JSON → Palette) and exporter (Palette → VS Code JSON)
// never disagree.
//
// Most of our role ids already match the VS Code form (same `editor.*`
// prefixes). The mappings below cover the cases where they diverge -
// typically because VS Code uses a sub-object (`editorCursor.foreground`)
// where we use a single field (`editor.cursorColor`), or where we add our
// own semantic group (`app.*`, `interactive.*`, `diagnostic.*`) that a
// theme author would spread across multiple VS Code keys.
//
// When exporting, the chrome roles (`app.*`) get projected to several
// VS Code keys so the exported theme still renders reasonably in a real
// VS Code install - see `ROLE_TO_VSCODE_KEYS`. When importing, we accept
// any of those VS Code keys as a signal for the role (first-match wins),
// alongside our native role ids.

import type { PaletteRole } from "../types";

/** For each of our roles, the VS Code `colors.*` keys an exporter should
 *  write. First key is the canonical one; additional keys spread chrome
 *  roles across the standard VS Code UI surfaces so the theme looks right
 *  in a real VS Code install. */
export const ROLE_TO_VSCODE_KEYS: Record<PaletteRole, readonly string[]> = {
  // Chrome - fan out to VS Code's many surface-specific keys.
  "app.background": [
    "sideBar.background",
    "activityBar.background",
    "statusBar.background",
    "panel.background",
    "titleBar.activeBackground",
  ],
  "app.backgroundOffset": [
    "tab.inactiveBackground",
    "editorGroupHeader.tabsBackground",
    "editorGroup.border",
  ],
  "app.foreground": [
    "foreground",
    "sideBar.foreground",
    "statusBar.foreground",
    "activityBar.foreground",
    "titleBar.activeForeground",
  ],
  "app.foregroundMuted": ["descriptionForeground"],
  "app.foregroundSubtle": ["widget.shadow"],
  "app.border": ["panel.border", "sideBar.border", "contrastBorder"],
  "accent.primary": ["textLink.foreground", "button.background"],
  "accent.danger": ["errorForeground", "inputValidation.errorBorder"],

  // Interactive - standard VS Code keys, map 1:1.
  "interactive.hoverBackground": ["list.hoverBackground"],
  "interactive.activeBackground": ["list.activeSelectionBackground"],
  "interactive.focusBorder": ["focusBorder"],
  "interactive.disabledForeground": ["disabledForeground"],

  // Editor - most match VS Code names; cursor and lineHighlight diverge.
  "editor.background": ["editor.background"],
  "editor.foreground": ["editor.foreground"],
  "editor.selectionBackground": ["editor.selectionBackground"],
  "editor.lineHighlight": ["editor.lineHighlightBackground"],
  "editor.cursorColor": ["editorCursor.foreground"],

  // Editor chrome - all standard VS Code keys.
  "editor.lineNumberForeground": ["editorLineNumber.foreground"],
  "editor.lineNumberActiveForeground": ["editorLineNumber.activeForeground"],
  "editor.indentGuideBackground": ["editorIndentGuide.background"],
  "editor.indentGuideActiveBackground": ["editorIndentGuide.activeBackground"],
  "editor.bracketMatchBackground": ["editorBracketMatch.background"],
  "editor.bracketMatchBorder": ["editorBracketMatch.border"],
  "editor.findMatchBackground": ["editor.findMatchBackground"],
  "editor.findMatchHighlightBackground": [
    "editor.findMatchHighlightBackground",
  ],
  "editor.selectionHighlightBackground": [
    "editor.selectionHighlightBackground",
  ],
  "editor.scrollbarSliderBackground": ["scrollbarSlider.background"],
  "editor.scrollbarSliderHoverBackground": ["scrollbarSlider.hoverBackground"],
  "editor.scrollbarSliderActiveBackground": [
    "scrollbarSlider.activeBackground",
  ],

  // Diagnostics - VS Code uses separate editor*/notification* families.
  "diagnostic.errorForeground": [
    "editorError.foreground",
    "notificationsErrorIcon.foreground",
  ],
  "diagnostic.warningForeground": [
    "editorWarning.foreground",
    "notificationsWarningIcon.foreground",
  ],
  "diagnostic.infoForeground": [
    "editorInfo.foreground",
    "notificationsInfoIcon.foreground",
  ],
  "diagnostic.hintForeground": ["editorHint.foreground"],
  // VS Code's git-added green is the closest stock "success" color.
  "diagnostic.successForeground": [
    "gitDecoration.addedResourceForeground",
    "notebookStatusSuccessIcon.foreground",
  ],

  // Tokens - projected into `tokenColors[]` by the exporter, not `colors`.
  "token.keyword": [],
  "token.string": [],
  "token.number": [],
  "token.comment": [],
  "token.function": [],
  "token.type": [],
  "token.variable": [],
  "token.operator": [],
};

/** Reverse lookup: VS Code `colors.*` key → our role. Importers use this
 *  so a VS Code theme that declares `editorLineNumber.foreground` ends up
 *  populating our `editor.lineNumberForeground` role. Only the first
 *  (canonical) VS Code key per role is reversed - the auxiliary keys are
 *  export-only (we don't want `sideBar.background` colliding with
 *  `app.background` on import if a theme sets both). */
export const VSCODE_KEY_TO_ROLE: Record<string, PaletteRole> = (() => {
  const map: Record<string, PaletteRole> = {};
  for (const [role, keys] of Object.entries(ROLE_TO_VSCODE_KEYS) as Array<
    [PaletteRole, readonly string[]]
  >) {
    if (keys.length === 0) continue;
    map[keys[0]!] = role;
  }
  return map;
})();

/** Scope canonicalization used by both importer (reading `tokenColors`)
 *  and exporter (emitting `tokenColors`). The exporter uses the first
 *  scope for each token role. */
export const TOKEN_ROLE_TO_CANONICAL_SCOPE: Record<
  Extract<PaletteRole, `token.${string}`>,
  string
> = {
  "token.keyword": "keyword",
  "token.string": "string",
  "token.number": "number",
  "token.comment": "comment",
  "token.function": "entity.name.function",
  "token.type": "entity.name.type",
  "token.variable": "variable",
  "token.operator": "keyword.operator",
};
