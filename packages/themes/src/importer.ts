// Theme JSON → Palette.
//
// Two call sites feed this:
//   1. The built-in catalog (hand-authored JSONs shipped in
//      `packages/themes/themes/`). Those declare every role under
//      `colors`, so the importer just copies values through.
//   2. VS Code theme JSONs imported by the owner (either committed as new
//      built-ins or user-loaded in the Theme Builder). VS Code themes
//      declare editor + token colors but none of our `app.*` chrome
//      roles — those need to be derived from what's present. Each
//      derivation has an explicit fallback chain so a sparse theme
//      doesn't produce an undefined role.
//
// The `missing-role → derive` logic is central and testable — snapshot
// tests in `test/importer.test.ts` lock a representative set of VS Code
// JSON fixtures to palette outputs. Any heuristic change is a reviewable
// snapshot diff.

import type {
  MonacoBase,
  Palette,
  PaletteRole,
  ThemeKind,
  ThemeSource,
} from "./types";
import { PALETTE_ROLES } from "./types";
import { VSCODE_KEY_TO_ROLE } from "./emitters/vscode-key-map";
import { clamp } from "@week0/utils";

export type RawThemeFile = {
  name: string;
  kind: ThemeKind;
  monacoBase: MonacoBase;
  source?: ThemeSource;
  /** Role name → hex. Flat map; same key shape as VS Code's `colors`. */
  colors?: Partial<Record<string, string>>;
  tokenColors?: Array<{
    scope: string | readonly string[];
    settings: { foreground?: string };
  }>;
};

/** Canonical scope → our token.* role mapping. VS Code themes use many
 *  more scopes but these cover the majority of code tokens we highlight. */
const SCOPE_TO_TOKEN_ROLE: Record<string, PaletteRole> = {
  keyword: "token.keyword",
  "keyword.control": "token.keyword",
  "storage.type": "token.keyword",
  string: "token.string",
  "string.quoted": "token.string",
  number: "token.number",
  "constant.numeric": "token.number",
  comment: "token.comment",
  "entity.name.function": "token.function",
  "support.function": "token.function",
  function: "token.function",
  "entity.name.type": "token.type",
  "support.type": "token.type",
  type: "token.type",
  variable: "token.variable",
  "variable.other": "token.variable",
  "keyword.operator": "token.operator",
  operator: "token.operator",
};

function matchTokenRole(scope: string | readonly string[]): PaletteRole | null {
  const scopes = Array.isArray(scope) ? scope : [scope];
  for (const s of scopes) {
    const direct = SCOPE_TO_TOKEN_ROLE[s];
    if (direct) return direct;
    // Fall back to prefix match ("keyword.control.flow" → "keyword.control" → keyword).
    for (const [prefix, role] of Object.entries(SCOPE_TO_TOKEN_ROLE)) {
      if (s === prefix || s.startsWith(prefix + ".")) return role;
    }
  }
  return null;
}

function normalizeHex(hex: string): string {
  // VS Code themes sometimes use `#rrggbbaa` or 3-digit shorthand. Normalize
  // to 6-digit RGB; drop alpha channels (Monaco accepts them in colors but
  // we don't want them leaking through to chrome CSS vars).
  const trimmed = hex.trim();
  if (!trimmed.startsWith("#")) return trimmed;
  if (trimmed.length === 4) {
    // #rgb → #rrggbb
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (trimmed.length === 9) return trimmed.slice(0, 7).toLowerCase();
  return trimmed.toLowerCase();
}

/** Mix two hex colors by a ratio (0 = a, 1 = b). Used for derived chrome
 *  roles like borders ("midway between background and foreground"). */
function mix(a: string, b: string, ratio: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const r = Math.round(ar + (br - ar) * ratio);
  const g = Math.round(ag + (bg - ag) * ratio);
  const bl = Math.round(ab + (bb - ab) * ratio);
  return rgbToHex(r, g, bl);
}

function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex).slice(1);
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Shift a hex color's brightness by `amount` (-1..1). Positive lightens,
 *  negative darkens. Used for `app.backgroundOffset` derivation. */
function shiftLightness(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const delta = Math.round(amount * 255);
  return rgbToHex(
    clamp(r + delta, 0, 255),
    clamp(g + delta, 0, 255),
    clamp(b + delta, 0, 255),
  );
}

/** Fallback chain for chrome roles when the source JSON didn't declare
 *  them (common for pure VS Code themes). Keyed so each derivation is
 *  one targeted rule, not a tangle of if/else. */
function deriveChromeRole(
  role: PaletteRole,
  declared: Partial<Record<PaletteRole, string>>,
  kind: ThemeKind,
): string {
  const editorBg =
    declared["editor.background"] ?? (kind === "dark" ? "#1e1e1e" : "#ffffff");
  const editorFg =
    declared["editor.foreground"] ?? (kind === "dark" ? "#d4d4d4" : "#000000");
  const offsetAmount = kind === "dark" ? 0.03 : -0.02;

  const accent =
    declared["accent.primary"] ??
    declared["editor.cursorColor"] ??
    (kind === "dark" ? "#569cd6" : "#007acc");

  switch (role) {
    case "app.background":
      return editorBg;
    case "app.backgroundOffset":
      return shiftLightness(editorBg, offsetAmount);
    case "app.foreground":
      return editorFg;
    case "app.foregroundMuted":
      return mix(editorFg, editorBg, 0.3);
    case "app.foregroundSubtle":
      return mix(editorFg, editorBg, 0.55);
    case "app.border":
      return mix(editorBg, editorFg, 0.15);
    case "accent.primary":
      return accent;
    case "accent.danger":
      return declared["diagnostic.errorForeground"] ?? "#e51400";

    case "interactive.hoverBackground":
      return (
        declared["app.backgroundOffset"] ??
        shiftLightness(editorBg, offsetAmount)
      );
    case "interactive.activeBackground":
      return mix(editorBg, accent, 0.2);
    case "interactive.focusBorder":
      return accent;
    case "interactive.disabledForeground":
      return mix(editorFg, editorBg, 0.55);

    case "editor.selectionBackground":
      return mix(editorBg, editorFg, 0.2);
    case "editor.lineHighlight":
      return shiftLightness(editorBg, offsetAmount * 0.6);
    case "editor.cursorColor":
      return editorFg;

    case "editor.lineNumberForeground":
      return mix(editorFg, editorBg, 0.6);
    case "editor.lineNumberActiveForeground":
      return mix(editorFg, editorBg, 0.2);
    case "editor.indentGuideBackground":
      return (
        declared["app.backgroundOffset"] ??
        shiftLightness(editorBg, offsetAmount)
      );
    case "editor.indentGuideActiveBackground":
      return mix(editorFg, editorBg, 0.6);
    case "editor.bracketMatchBackground":
      return (
        declared["editor.selectionBackground"] ?? mix(editorBg, editorFg, 0.2)
      );
    case "editor.bracketMatchBorder":
      return accent;
    case "editor.findMatchBackground":
      return kind === "dark" ? "#ea9b00" : "#ffeb3b";
    case "editor.findMatchHighlightBackground":
      return kind === "dark" ? "#9c6700" : "#fff59d";
    case "editor.selectionHighlightBackground":
      return (
        declared["editor.selectionBackground"] ?? mix(editorBg, editorFg, 0.15)
      );
    case "editor.scrollbarSliderBackground":
      return mix(editorFg, editorBg, 0.7);
    case "editor.scrollbarSliderHoverBackground":
      return mix(editorFg, editorBg, 0.55);
    case "editor.scrollbarSliderActiveBackground":
      return mix(editorFg, editorBg, 0.35);

    case "diagnostic.errorForeground":
      return "#e51400";
    case "diagnostic.warningForeground":
      return "#bf8803";
    case "diagnostic.infoForeground":
      return "#1a85ff";
    case "diagnostic.hintForeground":
      return mix(editorFg, editorBg, 0.4);
    case "diagnostic.successForeground":
      // VS Code's gitDecoration.addedResourceForeground greens by kind.
      // Themes that don't declare a success color get a sensible default
      // instead of inheriting info blue.
      return kind === "dark" ? "#89d185" : "#107c10";
    default:
      // Token roles handled by tokenColors fallbacks, not here.
      throw new Error(`No chrome derivation for role ${role}`);
  }
}

/** Default token colors when `tokenColors[]` doesn't cover a scope.
 *  Kept generic so even the sparsest VS Code theme produces a palette
 *  with every role filled. */
function defaultTokenColor(
  role: PaletteRole,
  declared: Partial<Record<PaletteRole, string>>,
  kind: ThemeKind,
): string {
  const fallback =
    declared["editor.foreground"] ?? (kind === "dark" ? "#d4d4d4" : "#000000");
  switch (role) {
    case "token.keyword":
      return kind === "dark" ? "#569cd6" : "#0000ff";
    case "token.string":
      return kind === "dark" ? "#ce9178" : "#a31515";
    case "token.number":
      return kind === "dark" ? "#b5cea8" : "#098658";
    case "token.comment":
      return kind === "dark" ? "#6a9955" : "#008000";
    case "token.function":
      return kind === "dark" ? "#dcdcaa" : "#795e26";
    case "token.type":
      return kind === "dark" ? "#4ec9b0" : "#267f99";
    case "token.variable":
      return kind === "dark" ? "#9cdcfe" : "#001080";
    case "token.operator":
      return fallback;
    default:
      return fallback;
  }
}

export function importFromThemeJson(raw: RawThemeFile): Palette {
  const declared: Partial<Record<PaletteRole, string>> = {};

  // Step 1 — copy every `colors[key]` entry. Accept keys in two forms:
  //   (a) our own role ids (how built-in JSONs declare them), or
  //   (b) standard VS Code `colors.*` keys (so a raw VS Code theme JSON
  //       drops in without a pre-processing pass).
  // Our-role form wins when both are declared on the same theme.
  for (const [key, value] of Object.entries(raw.colors ?? {})) {
    if (!value) continue;
    if ((PALETTE_ROLES as readonly string[]).includes(key)) {
      declared[key as PaletteRole] = normalizeHex(value);
      continue;
    }
    const mapped = VSCODE_KEY_TO_ROLE[key];
    if (mapped && !declared[mapped]) {
      declared[mapped] = normalizeHex(value);
    }
  }

  // Step 2 — resolve token.* roles from `tokenColors[]` entries.
  for (const entry of raw.tokenColors ?? []) {
    const role = matchTokenRole(entry.scope);
    if (!role) continue;
    if (declared[role]) continue; // first match wins
    const fg = entry.settings.foreground;
    if (fg) declared[role] = normalizeHex(fg);
  }

  // Step 3 — fill missing roles via derivation. Chrome from editor
  // colors, tokens from kind-aware defaults.
  const palette = {} as Palette;
  for (const role of PALETTE_ROLES) {
    if (declared[role]) {
      palette[role] = declared[role]!;
      continue;
    }
    if (role.startsWith("token.")) {
      palette[role] = defaultTokenColor(role, declared, raw.kind);
    } else {
      palette[role] = deriveChromeRole(role, declared, raw.kind);
    }
  }
  return palette;
}
