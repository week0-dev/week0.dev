// Public API barrel.

export type {
  Palette,
  PaletteRole,
  Theme,
  ThemeKind,
  ThemeMeta,
  ThemeSource,
  MonacoBase,
} from "./types";
export { PALETTE_ROLES, roleToCssVarName } from "./types";

export {
  builtinThemes,
  findBuiltinTheme,
  mergeThemes,
  missingRoles,
} from "./catalog";

export { importFromThemeJson, type RawThemeFile } from "./importer";

export {
  buildCssVars,
  buildCssVarsBlock,
  buildCatalogStylesheet,
  buildBaseLayer,
} from "./emitters/css";
export { buildMonacoTheme, type IStandaloneThemeData } from "./emitters/monaco";
export { buildPrismCss } from "./emitters/prism";
export { exportToVscodeJson } from "./emitters/vscode";
export {
  ROLE_TO_VSCODE_KEYS,
  VSCODE_KEY_TO_ROLE,
  TOKEN_ROLE_TO_CANONICAL_SCOPE,
} from "./emitters/vscode-key-map";

export { applyPalette, applyPaletteTheme } from "./applyPalette";
export { createThemeSignal, type ActiveTheme } from "./createThemeSignal";

export { ThemePicker, type ThemePickerProps } from "./components/ThemePicker";
export {
  ThemePickerModal,
  type ThemePickerModalProps,
} from "./components/ThemePickerModal";
export {
  ThemePickerButton,
  type ThemePickerButtonProps,
} from "./components/ThemePickerButton";
export { ThemeSwatch, type ThemeSwatchProps } from "./components/ThemeSwatch";
export {
  FavoriteSlot,
  type FavoriteSlotProps,
} from "./components/FavoriteSlot";

// `ThemeBuilder` lives at `@week0/themes/builder`, not here: it carries a
// vendored color picker, and the root route imports this barrel, so exporting
// it from here ships the builder on every page.

export {
  registerAllThemes,
  defaultPaletteIdForKind,
  resolvePaletteId,
} from "./monaco-register";
