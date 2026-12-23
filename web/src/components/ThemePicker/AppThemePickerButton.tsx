// Paintbrush-icon picker. Choosing a theme ALWAYS sets it as the
// favorite for its kind AND flips themeKind to match - so picking a
// dark theme while in light mode naturally switches to dark. No "apply
// one-off" override; the system state is just `themeKind` + the two
// favorites.

import { createMemo, type JSX } from "solid-js";
import {
  builtinThemes,
  findBuiltinTheme,
  resolvePaletteId,
  ThemePickerButton,
  type Theme,
} from "@week0/themes";
import { useTheme } from "@week0/db";
import { setFavoriteTheme, setThemeKind } from "~/server/handlers/user/session";
// import { useLocalizedHref } from "@week0/i18n/hooks";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "AppThemePickerButton" });

const CATALOG = builtinThemes();

export function AppThemePickerButton(): JSX.Element {
  const {
    effectiveTheme,
    themeKind,
    favoriteLight,
    favoriteDark,
    setOptimisticSession,
  } = useTheme();

  const themes = createMemo<readonly Theme[]>(() => CATALOG);
  const activeId = createMemo(() =>
    resolvePaletteId({
      favoriteLight: favoriteLight(),
      favoriteDark: favoriteDark(),
      effectiveKind: effectiveTheme(),
    }),
  );

  function onSelect(id: string) {
    const picked = findBuiltinTheme(id);
    if (!picked) return;
    // Palette's kind determines both the favorite slot and the new mode.
    const kind =
      picked.meta.kind === "high-contrast" ? "dark" : picked.meta.kind;

    const prevThemeKind = themeKind();
    const prevFavorite = kind === "light" ? favoriteLight() : favoriteDark();
    const favoriteKey =
      kind === "light" ? "favoriteLightTheme" : "favoriteDarkTheme";
    setOptimisticSession({ [favoriteKey]: id, themeKind: kind });
    Promise.all([
      setFavoriteTheme({ data: { kind, themeId: id } }),
      setThemeKind({ data: { themeKind: kind } }),
    ]).catch((err) => {
      log.error({ err, id }, "theme selection failed; reverting");
      setOptimisticSession({
        [favoriteKey]: prevFavorite,
        themeKind: prevThemeKind,
      });
    });
  }

  return (
    <ThemePickerButton
      themes={themes()}
      activeId={activeId()}
      favoriteLight={favoriteLight() ?? undefined}
      favoriteDark={favoriteDark() ?? undefined}
      onSelect={onSelect}
      // headerActions={() => (
      //   <a
      //     href={localizeHref("/settings/themes/new")}
      //     class="rounded border border-background-offset px-3 py-1 text-xs text-foreground-muted hover:bg-background-offset hover:text-foreground"
      //   >
      //     + Create new theme
      //   </a>
      // )}
    />
  );
}
