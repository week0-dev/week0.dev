// Palette → VS Code `color-theme.json`. The emitted file loads in a real
// VS Code install: our 24 editor/chrome/diagnostic/interactive roles
// fan out to standard VS Code `colors.*` keys (see `vscode-key-map`),
// and token roles reconstruct into a `tokenColors[]` array via the
// canonical scope lookup. Chrome roles that don't have a 1:1 VS Code
// key (`app.background`, etc.) are projected to several surface-specific
// keys so the exported theme still looks cohesive in VS Code.
//
// Round-trip property: `importFromThemeJson(JSON.parse(exportToVscodeJson(t)))`
// recovers every editor/interactive/diagnostic role (since those are
// 1:1 in both directions). The `app.*` chrome roles don't round-trip
// perfectly - they get fanned out to standard VS Code UI keys that the
// importer doesn't read back, so a re-import rebuilds them via its
// `editor.*` fallback chain. That's fine for the export use case (ship
// to VS Code) but means "export then import" is lossy for chrome.

import type { Theme } from "../types";
import {
  ROLE_TO_VSCODE_KEYS,
  TOKEN_ROLE_TO_CANONICAL_SCOPE,
} from "./vscode-key-map";

type VscodeThemeFile = {
  name: string;
  type: "light" | "dark" | "hc";
  colors: Record<string, string>;
  tokenColors: Array<{
    scope: string;
    settings: { foreground: string };
  }>;
};

function kindToVscodeType(
  kind: Theme["meta"]["kind"],
): VscodeThemeFile["type"] {
  if (kind === "light") return "light";
  if (kind === "dark") return "dark";
  return "hc";
}

export function exportToVscodeJson(theme: Theme): string {
  const colors: Record<string, string> = {};
  for (const [role, keys] of Object.entries(ROLE_TO_VSCODE_KEYS) as Array<
    [keyof typeof ROLE_TO_VSCODE_KEYS, readonly string[]]
  >) {
    if (keys.length === 0) continue; // tokens handled below
    const value = theme.palette[role];
    for (const key of keys) {
      colors[key] = value;
    }
  }

  const tokenColors: VscodeThemeFile["tokenColors"] = Object.entries(
    TOKEN_ROLE_TO_CANONICAL_SCOPE,
  ).map(([role, scope]) => ({
    scope,
    settings: {
      foreground:
        theme.palette[role as keyof typeof TOKEN_ROLE_TO_CANONICAL_SCOPE],
    },
  }));

  const out: VscodeThemeFile = {
    name: theme.meta.name,
    type: kindToVscodeType(theme.meta.kind),
    colors,
    tokenColors,
  };
  return JSON.stringify(out, null, 2);
}
