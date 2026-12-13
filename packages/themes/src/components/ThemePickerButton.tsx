// Paintbrush-icon button that opens the ThemePickerModal. Sits next to
// the light/dark toggle in the TopBar. Fully controlled — caller owns
// the `open` state and the onSelect / onSetFavorite handlers, so the
// button composes equally in TopBar and Settings.

import { createSignal, type JSX } from "solid-js";
import { PaletteIcon } from "@week0/icons/PaletteIcon";
import type { Theme, ThemeKind } from "../types";
import { ThemePickerModal } from "./ThemePickerModal";

export type ThemePickerButtonProps = {
  themes: readonly Theme[];
  activeId: string;
  favoriteLight?: string;
  favoriteDark?: string;
  onSelect: (id: string) => void;
  onSetFavorite?: (id: string, kind: ThemeKind) => void;
  /** Optional slot for the modal header — e.g. a link into the
   *  theme-builder route. */
  headerActions?: () => JSX.Element;
  /** Label for a11y. Defaults to "Choose theme". */
  ariaLabel?: string;
};

export function ThemePickerButton(props: ThemePickerButtonProps): JSX.Element {
  const [open, setOpen] = createSignal(false);
  return (
    <>
      <button
        type="button"
        aria-label={props.ariaLabel ?? "Choose theme"}
        data-testid="theme-picker-button"
        class="rounded border border-background-offset p-1 text-base hover:bg-background-offset"
        onClick={() => setOpen(true)}
      >
        <PaletteIcon />
      </button>
      <ThemePickerModal
        open={open()}
        onClose={() => setOpen(false)}
        themes={props.themes}
        activeId={props.activeId}
        favoriteLight={props.favoriteLight}
        favoriteDark={props.favoriteDark}
        onSelect={props.onSelect}
        onSetFavorite={props.onSetFavorite}
        headerActions={props.headerActions}
      />
    </>
  );
}
