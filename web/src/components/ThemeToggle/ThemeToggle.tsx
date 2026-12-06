// Binary light/dark quick toggle. Always writes an explicit themeKind
// — "follow system" is the implicit never-touched state (themeKind ===
// null) and is configurable in Settings, not here. Optimistic: the DOM
// applies instantly via applyPalette; server-fn confirmation is
// background. Icon shows the *target* mode (sun when currently dark).

import { createMemo, Show } from "solid-js";
import { useRouter } from "@tanstack/solid-router";
import { MdFillLight_mode } from "solid-icons/md/MdFillLight_mode";
import { MdFillDark_mode } from "solid-icons/md/MdFillDark_mode";
import { useTheme } from "@learnrobotics/db";
import { applyPalette, resolvePaletteId } from "@learnrobotics/themes";
import { setThemeKind } from "~/server/session";
import { logger } from "~/lib/logger";

const log = logger.child({ scope: "ThemeToggle" });

export function ThemeToggle() {
  const router = useRouter();
  const { effectiveTheme, themeKind, favoriteLight, favoriteDark } = useTheme();

  const label = createMemo(() =>
    effectiveTheme() === "dark" ? "Switch to light" : "Switch to dark",
  );

  async function toggle() {
    const prevKind = themeKind();
    const nextKind: "light" | "dark" =
      effectiveTheme() === "dark" ? "light" : "dark";
    log.info({ from: prevKind, to: nextKind }, "toggle clicked");

    applyPalette(
      resolvePaletteId({
        favoriteLight: favoriteLight(),
        favoriteDark: favoriteDark(),
        effectiveKind: nextKind,
      }),
    );

    try {
      await setThemeKind({ data: { themeKind: nextKind } });
      await router.invalidate();
    } catch (err) {
      log.error({ err }, "setThemeKind failed; reverting");
      applyPalette(
        resolvePaletteId({
          favoriteLight: favoriteLight(),
          favoriteDark: favoriteDark(),
          effectiveKind: effectiveTheme(),
        }),
      );
    }
  }

  return (
    <button
      type="button"
      aria-label={label()}
      class="rounded border border-background-offset p-1 text-base hover:bg-background-offset"
      onClick={toggle}
    >
      <Show when={effectiveTheme() === "dark"} fallback={<MdFillDark_mode />}>
        <MdFillLight_mode />
      </Show>
    </button>
  );
}
