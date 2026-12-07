// Binary light/dark quick toggle. Always writes an explicit themeKind
// — "follow system" is the implicit never-touched state (themeKind ===
// null) and is configurable in Settings, not here. Fully optimistic:
// `setOptimisticSession` flips the context reactive synchronously
// (icon + Monaco + everything else react immediately via
// `HtmlThemeClassSync`), and the server POST is fire-and-forget. Icon
// shows the *target* mode (sun when currently dark).

import { createMemo, Show } from "solid-js";
import { MdFillLight_mode } from "solid-icons/md/MdFillLight_mode";
import { MdFillDark_mode } from "solid-icons/md/MdFillDark_mode";
import { useTheme } from "@week0/db";
import { setThemeKind } from "~/server/session";
import { logger } from "~/lib/logger";

const log = logger.child({ scope: "ThemeToggle" });

export function ThemeToggle() {
  const { effectiveTheme, themeKind, setOptimisticSession } = useTheme();

  const label = createMemo(() =>
    effectiveTheme() === "dark" ? "Switch to light" : "Switch to dark",
  );

  function toggle() {
    const prevKind = themeKind();
    const nextKind: "light" | "dark" =
      effectiveTheme() === "dark" ? "light" : "dark";
    log.info({ from: prevKind, to: nextKind }, "toggle clicked");

    setOptimisticSession({ themeKind: nextKind });
    setThemeKind({ data: { themeKind: nextKind } }).catch((err) => {
      log.error({ err }, "setThemeKind failed; reverting");
      setOptimisticSession({ themeKind: prevKind });
    });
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
