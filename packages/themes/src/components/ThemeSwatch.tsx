// A compact preview of a theme - renders a strip with the chrome
// background, editor surface + a tiny syntax-highlighted code snippet,
// and three diagnostic pips. Uses the theme's palette *directly* (not
// the active palette CSS vars) so a swatch can render the right colors
// without having to apply the theme globally first.

import { Show, type JSX } from "solid-js";
import type { Theme } from "../types";

export type ThemeSwatchProps = {
  theme: Theme;
  /** Highlight state (favorite star, selected ring). */
  isFavorite?: boolean;
  isSelected?: boolean;
  onClick?: () => void;
  class?: string;
};

export function ThemeSwatch(props: ThemeSwatchProps): JSX.Element {
  const p = () => props.theme.palette;
  return (
    <button
      type="button"
      data-testid={`theme-swatch-${props.theme.meta.id}`}
      onClick={props.onClick}
      aria-pressed={props.isSelected}
      class={`group relative block w-full overflow-hidden rounded border text-left transition-shadow ${
        props.class ?? ""
      }`}
      style={{
        "background-color": p()["app.background"],
        "border-color": props.isSelected
          ? p()["accent.primary"]
          : p()["app.border"],
        "box-shadow": props.isSelected
          ? `0 0 0 2px ${p()["accent.primary"]}`
          : undefined,
      }}
    >
      <div class="flex flex-col gap-2 p-3">
        <div class="flex items-start justify-between gap-2">
          <div class="flex min-w-0 flex-col gap-0.5">
            <span
              class="text-sm font-medium"
              style={{ color: p()["app.foreground"] }}
            >
              {props.theme.meta.name}
            </span>
            <Show when={props.theme.meta.description}>
              <span
                class="text-xs leading-snug"
                style={{ color: p()["app.foregroundMuted"] }}
              >
                {props.theme.meta.description}
              </span>
            </Show>
          </div>
          {props.isFavorite ? (
            <span
              class="text-xs"
              style={{ color: p()["accent.primary"] }}
              aria-label="Favorite"
            >
              ★
            </span>
          ) : null}
        </div>

        <div
          class="rounded border px-3 py-2 font-mono text-[11px] leading-relaxed"
          style={{
            "background-color": p()["editor.background"],
            "border-color": p()["app.border"],
            color: p()["editor.foreground"],
          }}
        >
          <div>
            <span style={{ color: p()["token.keyword"] }}>class</span>{" "}
            <span style={{ color: p()["token.type"] }}>Main</span>{" "}
            <span style={{ color: p()["token.operator"] }}>{"{"}</span>
          </div>
          <div class="pl-2">
            <span style={{ color: p()["token.keyword"] }}>return</span>{" "}
            <span style={{ color: p()["token.string"] }}>"hello"</span>
            <span style={{ color: p()["token.operator"] }}>;</span>
          </div>
          <div>
            <span style={{ color: p()["token.operator"] }}>{"}"}</span>
          </div>
        </div>

        <div class="flex items-center gap-2 text-[10px] uppercase tracking-wide">
          <span style={{ color: p()["diagnostic.errorForeground"] }}>
            ● error
          </span>
          <span style={{ color: p()["diagnostic.warningForeground"] }}>
            ● warn
          </span>
          <span style={{ color: p()["diagnostic.infoForeground"] }}>
            ● info
          </span>
        </div>
      </div>
    </button>
  );
}
