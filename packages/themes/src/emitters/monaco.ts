// Emit a Monaco `IStandaloneThemeData` from a Palette. Monaco's theme
// data structure splits color roles into:
//   - `rules`: per-token foreground/background/fontStyle (matched by
//     TextMate-style `token` string)
//   - `colors`: a flat map keyed by VS Code color id (e.g. `editor.background`)
// Monaco wants hex *without* `#` in `rules[].foreground`, but *with* `#`
// in `colors.*`. This emitter handles the quirk.

import type { Theme } from "../types";

// Minimal mirror of Monaco's IStandaloneThemeData shape so this file
// typechecks without a monaco-editor devDep at the type layer.
export type IStandaloneThemeData = {
  base: "vs" | "vs-dark" | "hc-black" | "hc-light";
  inherit: boolean;
  rules: Array<{
    token: string;
    foreground?: string;
    background?: string;
    fontStyle?: string;
  }>;
  colors: Record<string, string>;
};

function stripHash(hex: string): string {
  return hex.replace(/^#/, "");
}

/** Monaco's rules matcher works on TextMate-ish token strings. Our
 *  `token.<name>` roles get compiled to just `<name>`. */
export function buildMonacoTheme(theme: Theme): IStandaloneThemeData {
  const p = theme.palette;
  return {
    base: theme.meta.monacoBase,
    inherit: true,
    rules: [
      { token: "keyword", foreground: stripHash(p["token.keyword"]) },
      { token: "string", foreground: stripHash(p["token.string"]) },
      { token: "number", foreground: stripHash(p["token.number"]) },
      { token: "comment", foreground: stripHash(p["token.comment"]) },
      {
        token: "entity.name.function",
        foreground: stripHash(p["token.function"]),
      },
      { token: "function", foreground: stripHash(p["token.function"]) },
      { token: "type", foreground: stripHash(p["token.type"]) },
      { token: "entity.name.type", foreground: stripHash(p["token.type"]) },
      { token: "variable", foreground: stripHash(p["token.variable"]) },
      { token: "operator", foreground: stripHash(p["token.operator"]) },
      // Fallback for untyped tokens - Monaco applies editor.foreground
      // when a token has no rule, but being explicit avoids a flash.
      { token: "", foreground: stripHash(p["editor.foreground"]) },
    ],
    colors: {
      "editor.background": p["editor.background"],
      "editor.foreground": p["editor.foreground"],
      "editor.selectionBackground": p["editor.selectionBackground"],
      "editor.selectionHighlightBackground":
        p["editor.selectionHighlightBackground"],
      "editor.lineHighlightBackground": p["editor.lineHighlight"],
      "editorCursor.foreground": p["editor.cursorColor"],
      "editorLineNumber.foreground": p["editor.lineNumberForeground"],
      "editorLineNumber.activeForeground":
        p["editor.lineNumberActiveForeground"],
      "editorIndentGuide.background": p["editor.indentGuideBackground"],
      "editorIndentGuide.activeBackground":
        p["editor.indentGuideActiveBackground"],
      "editorBracketMatch.background": p["editor.bracketMatchBackground"],
      "editorBracketMatch.border": p["editor.bracketMatchBorder"],
      "editor.findMatchBackground": p["editor.findMatchBackground"],
      "editor.findMatchHighlightBackground":
        p["editor.findMatchHighlightBackground"],
      "scrollbarSlider.background": p["editor.scrollbarSliderBackground"],
      "scrollbarSlider.hoverBackground":
        p["editor.scrollbarSliderHoverBackground"],
      "scrollbarSlider.activeBackground":
        p["editor.scrollbarSliderActiveBackground"],
      "editorError.foreground": p["diagnostic.errorForeground"],
      "editorWarning.foreground": p["diagnostic.warningForeground"],
      "editorInfo.foreground": p["diagnostic.infoForeground"],
      "editorHint.foreground": p["diagnostic.hintForeground"],
      focusBorder: p["interactive.focusBorder"],
    },
  };
}
