// Thin wrapper that opens <ThemePicker> as a centered modal via the
// shared `showModal` controller in @week0/ui. Fully controlled
// — caller flips `open` and reacts to `onClose`. The underlying modal
// manager owns the backdrop, shadow, Escape, and click-outside.

import { createEffect, onCleanup, type JSX } from "solid-js";
import { showModal } from "@week0/ui";
import { ThemePicker, type ThemePickerProps } from "./ThemePicker";

export type ThemePickerModalProps = ThemePickerProps & {
  open: boolean;
  onClose: () => void;
};

export function ThemePickerModal(props: ThemePickerModalProps): JSX.Element {
  let close: (() => void) | null = null;

  createEffect(() => {
    if (props.open && !close) {
      const handle = showModal(
        () => (
          <div class="flex flex-col gap-4 p-5">
            <ThemePicker
              themes={props.themes}
              activeId={props.activeId}
              favoriteLight={props.favoriteLight}
              favoriteDark={props.favoriteDark}
              onSelect={(id) => {
                props.onSelect(id);
                props.onClose();
              }}
              onSetFavorite={props.onSetFavorite}
              headerActions={props.headerActions}
            />
            <div class="flex items-center justify-end pt-2">
              <button
                type="button"
                onClick={() => props.onClose()}
                class="rounded border border-background-offset px-3 py-1 text-xs text-foreground-muted hover:bg-background-offset hover:text-foreground"
              >
                Close
              </button>
            </div>
          </div>
        ),
        {
          size: "xl",
          placement: { rowStart: 1, rowEnd: 13 },
          onClose: () => {
            close = null;
            props.onClose();
          },
        },
      );
      close = handle;
    } else if (!props.open && close) {
      const c = close;
      close = null;
      c();
    }
  });

  onCleanup(() => {
    if (close) {
      const c = close;
      close = null;
      c();
    }
  });

  return null;
}
