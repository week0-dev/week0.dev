// Standalone route that mounts the themes-package's <ThemeBuilder>.
// Save → createCustomTheme server fn → navigates back to /settings with
// the new theme available in the picker. Export → downloads a JSON
// file. Monaco preview inside the builder renders a Java sample live-
// themed by the working palette.

import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/solid-router";
import { ThemeBuilder } from "@week0/themes";
import { TopBar } from "~/components/TopBar/TopBar";
import { createCustomThemeFn } from "~/server/themes";
import { setFavoriteTheme, setThemeKind } from "~/server/session";
import { logger } from "~/lib/logger";
import { localizeHref } from "~/paraglide/runtime";

const log = logger.child({ scope: "theme-builder" });

export const Route = createFileRoute("/settings/themes/new")({
  component: NewThemeRoute,
});

function NewThemeRoute() {
  const navigate = useNavigate();
  const router = useRouter();

  async function onSave(payload: {
    meta: {
      name: string;
      kind: "light" | "dark" | "high-contrast";
      monacoBase: "vs" | "vs-dark" | "hc-black" | "hc-light";
    };
    palette: Record<string, string>;
  }) {
    log.info({ name: payload.meta.name }, "builder: saving custom theme");
    try {
      const res = await createCustomThemeFn({
        data: {
          name: payload.meta.name,
          kind: payload.meta.kind,
          monacoBase: payload.meta.monacoBase,
          palette: payload.palette,
        },
      });
      log.info({ id: res.id }, "builder: saved");
      // Set the new theme as the favorite for its kind + flip mode to
      // match, so it becomes active immediately on the next render.
      const kind =
        payload.meta.kind === "high-contrast" ? "dark" : payload.meta.kind;
      await setFavoriteTheme({ data: { kind, themeId: res.id } });
      await setThemeKind({ data: { themeKind: kind } });
      await router.invalidate();
      navigate({ to: "/settings" });
    } catch (err) {
      log.error({ err }, "createCustomTheme failed");
    }
  }

  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-6xl px-6 py-8">
        <nav
          aria-label="Breadcrumb"
          class="mb-4 flex items-center gap-1.5 text-xs text-foreground-muted"
        >
          <a
            href={localizeHref("/settings")}
            class="hover:text-foreground hover:underline"
          >
            Settings
          </a>
          <span class="text-foreground-subtle">›</span>
          <span class="font-medium text-foreground">New theme</span>
        </nav>
        <ThemeBuilder onSave={onSave} />
      </main>
    </>
  );
}
