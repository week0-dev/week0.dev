// Statically load every theme JSON sibling at `packages/themes/themes/`
// and present them as a validated `Theme[]`. Vite's `import.meta.glob`
// resolves relative to this file, so the glob below points at
// `../themes/*.json`. Eager + `?raw` would also work, but importing as
// JSON gives us typed parsing for free.

import type {
  MonacoBase,
  Palette,
  PaletteRole,
  Theme,
  ThemeKind,
  ThemeMeta,
  ThemeSource,
} from "./types";
import { PALETTE_ROLES } from "./types";
import { importFromThemeJson } from "./importer";

type RawThemeFile = {
  name: string;
  description?: string;
  kind: ThemeKind;
  monacoBase: MonacoBase;
  source?: ThemeSource;
  colors?: Partial<Record<PaletteRole, string>>;
  tokenColors?: Array<{
    scope: string | readonly string[];
    settings: { foreground?: string };
  }>;
};

/**
 * Eagerly-loaded JSON modules. The keys are relative paths like
 * "../themes/vscode-dark.json"; we lift the filename stem out as the
 * theme id so downstream code doesn't care where on disk the file lives.
 */
const rawModules = import.meta.glob<{ default: RawThemeFile }>(
  "../themes/*.json",
  { eager: true },
);

function idFromPath(path: string): string {
  const file = path.split("/").pop()!;
  return file.replace(/\.json$/, "");
}

function buildBuiltinTheme(id: string, raw: RawThemeFile): Theme {
  const palette = importFromThemeJson(raw);
  const meta: ThemeMeta = {
    id,
    name: raw.name,
    description: raw.description,
    kind: raw.kind,
    monacoBase: raw.monacoBase,
    source: raw.source ?? "owner",
  };
  return { meta, palette };
}

// Explicit lead order: the two learnrobotics defaults come first so the
// picker opens on "what we recommend." Everything else is alphabetical.
const PINNED_LEAD_IDS = ["learnrobotics-light", "learnrobotics-dark"] as const;

const BUILTIN_CATALOG: readonly Theme[] = Object.entries(rawModules)
  .map(([path, mod]) => buildBuiltinTheme(idFromPath(path), mod.default))
  .sort((a, b) => {
    const ai = PINNED_LEAD_IDS.indexOf(a.meta.id as never);
    const bi = PINNED_LEAD_IDS.indexOf(b.meta.id as never);
    if (ai !== -1 || bi !== -1) {
      return (
        (ai === -1 ? PINNED_LEAD_IDS.length : ai) -
        (bi === -1 ? PINNED_LEAD_IDS.length : bi)
      );
    }
    return a.meta.id.localeCompare(b.meta.id);
  });

export function builtinThemes(): readonly Theme[] {
  return BUILTIN_CATALOG;
}

export function findBuiltinTheme(id: string): Theme | undefined {
  return BUILTIN_CATALOG.find((t) => t.meta.id === id);
}

/**
 * Merge built-in themes with any user-authored custom themes passed in.
 * Called from the session context so the merged list is reactive.
 */
export function mergeThemes(customs: readonly Theme[]): readonly Theme[] {
  const seen = new Set(BUILTIN_CATALOG.map((t) => t.meta.id));
  const merged = [...BUILTIN_CATALOG];
  for (const custom of customs) {
    if (seen.has(custom.meta.id)) continue;
    merged.push(custom);
    seen.add(custom.meta.id);
  }
  return merged;
}

/** Internal diagnostic - used by tests to guarantee every role is present
 *  in every shipped theme. */
export function missingRoles(theme: Theme): PaletteRole[] {
  const palette = theme.palette as Palette;
  return PALETTE_ROLES.filter((r) => !palette[r]);
}
