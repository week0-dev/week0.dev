// Settings-page row - "Favorite light theme" / "Favorite dark theme"
// with a mini preview and an edit button that opens the full picker
// pre-filtered to the appropriate kind.

import { Show, type JSX } from "solid-js";
import type { Theme, ThemeKind } from "../types";
import { ThemeSwatch } from "./ThemeSwatch";

export type FavoriteSlotProps = {
  kind: ThemeKind;
  theme: Theme | undefined;
  onEdit: () => void;
};

export function FavoriteSlot(props: FavoriteSlotProps): JSX.Element {
  const label = () =>
    props.kind === "light"
      ? "Favorite light theme"
      : props.kind === "dark"
        ? "Favorite dark theme"
        : "Favorite high-contrast theme";

  return (
    <div
      class="flex items-center justify-between gap-4 rounded border border-background-offset p-3"
      data-testid={`favorite-slot-${props.kind}`}
    >
      <div class="flex flex-col gap-1">
        <h3 class="text-sm font-medium">{label()}</h3>
        <Show
          when={props.theme}
          fallback={
            <span class="text-xs text-foreground-muted">None selected</span>
          }
        >
          {(theme) => (
            <span class="text-xs text-foreground-muted">
              {theme().meta.name}
            </span>
          )}
        </Show>
      </div>
      <div class="flex items-center gap-3">
        <Show when={props.theme}>
          {(theme) => (
            <div class="w-40">
              <ThemeSwatch theme={theme()} />
            </div>
          )}
        </Show>
        <button
          type="button"
          onClick={props.onEdit}
          class="rounded border border-background-offset px-3 py-1 text-xs text-foreground-muted hover:bg-background-offset hover:text-foreground"
        >
          Change
        </button>
      </div>
    </div>
  );
}
