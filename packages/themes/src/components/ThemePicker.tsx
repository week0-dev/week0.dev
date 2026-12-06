// Picker body — grid of theme swatches grouped by kind. Shared between
// the TopBar modal, the Settings modal, and the Theme Builder's "open
// in builder from here" entry point. Fully controlled — caller owns
// active-theme + favorites state.

import { For, Show, type JSX, createMemo } from "solid-js";
import type { Theme, ThemeKind } from "../types";
import { ThemeSwatch } from "./ThemeSwatch";

export type ThemePickerProps = {
  themes: readonly Theme[];
  activeId: string;
  favoriteLight?: string;
  favoriteDark?: string;

  onSelect: (id: string) => void;
  /** Called when the user hits "set as favorite for this kind" on a
   *  swatch — the caller resolves the kind from the theme. */
  onSetFavorite?: (id: string, kind: ThemeKind) => void;

  /** Optional slot — rendered in the header, e.g. the "Create a new
   *  theme" button that routes to the builder. */
  headerActions?: () => JSX.Element;
};

export function ThemePicker(props: ThemePickerProps): JSX.Element {
  const grouped = createMemo(() => {
    const byKind: Record<ThemeKind, Theme[]> = {
      light: [],
      dark: [],
      "high-contrast": [],
    };
    for (const theme of props.themes) {
      byKind[theme.meta.kind].push(theme);
    }
    return byKind;
  });

  const favoriteFor = (kind: ThemeKind) =>
    kind === "light" ? props.favoriteLight : props.favoriteDark;

  return (
    <div class="flex flex-col gap-6" data-testid="theme-picker">
      <div class="flex flex-col gap-2">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-semibold">Themes</h2>
          <Show when={props.headerActions}>{props.headerActions!()}</Show>
        </div>
        <p class="text-xs text-foreground-muted">
          Themes besides week0 official ones are experimental, they might not
          look great in every environment. Monokai is my personal favorite.
        </p>
      </div>

      <For
        each={(["light", "dark", "high-contrast"] as const).filter(
          (k) => grouped()[k].length > 0,
        )}
      >
        {(kind) => (
          <section class="flex flex-col gap-2">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
              {kind === "high-contrast" ? "High Contrast" : kind}
            </h3>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <For each={grouped()[kind]}>
                {(theme) => (
                  <div class="relative">
                    <ThemeSwatch
                      theme={theme}
                      isSelected={theme.meta.id === props.activeId}
                      isFavorite={theme.meta.id === favoriteFor(kind)}
                      onClick={() => props.onSelect(theme.meta.id)}
                    />
                    <Show when={props.onSetFavorite}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          props.onSetFavorite!(theme.meta.id, kind);
                        }}
                        class="absolute bottom-2 right-2 rounded border border-background-offset bg-background px-2 py-0.5 text-[10px] text-foreground-muted hover:bg-background-offset hover:text-foreground"
                        aria-label={`Set ${theme.meta.name} as favorite ${kind} theme`}
                      >
                        {theme.meta.id === favoriteFor(kind)
                          ? "★ favorite"
                          : "set favorite"}
                      </button>
                    </Show>
                  </div>
                )}
              </For>
            </div>
          </section>
        )}
      </For>
    </div>
  );
}
