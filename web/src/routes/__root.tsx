import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  useMatch,
  useRouter,
} from "@tanstack/solid-router";
import { createEffect, onMount, Show } from "solid-js";
import { HydrationScript, isServer } from "solid-js/web";
import * as offlinePrefetch from "@week0/offline/prefetch";
import { content } from "@week0/content";
import { prefetchContext } from "~/offline/hooks";
import { registerRecordingFetcher } from "~/offline/init";
import { createServerFn } from "@tanstack/solid-start";
import { logger } from "@week0/logging";
import { EditorDataProvider, UserDataProvider, useTheme } from "@week0/db";
import { getSession } from "~/server/session";
import { ErrorPage } from "~/components/ErrorPage/ErrorPage";
import { ModalManagerProvider } from "@week0/ui";
import { MdxAnchorOverrideContext } from "@week0/markdown";
import { Link, absolutizeHref } from "~/components/Link";
import { TermsGate } from "~/components/TermsGate/TermsGate";
import {
  applyPalette,
  buildBaseLayer,
  buildCatalogStylesheet,
  builtinThemes,
  findBuiltinTheme,
  resolvePaletteId,
} from "@week0/themes";
import {
  EnvironmentProvider,
  type Environment,
} from "~/lib/environment-context";
import { getLocale, getUrlOrigin } from "~/paraglide/runtime";
import { m } from "~/paraglide/messages";
import { siteJsonLd } from "@week0/jsonld";
import styles from "~/styles.css?url";
import plexSans400 from "@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Regular-Latin1.woff2?url";
import plexSans600 from "@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-SemiBold-Latin1.woff2?url";

// Pre-rendered palette CSS, served inline so the first paint has
// complete rules before hydration. Two parts:
//   - Base layer: when `<html>` has no `[data-palette]` yet (user has
//     never set a mode), `prefers-color-scheme` picks between the two
//     learnrobotics defaults.
//   - Catalog: one `:root[data-palette="<id>"] { ... }` block per
//     built-in so toggling between themes on the client is a cheap
//     attribute flip, not a `<style>` injection.
// Emitted once per module load.
const LEARNROBOTICS_LIGHT = findBuiltinTheme("learnrobotics-light")!;
const LEARNROBOTICS_DARK = findBuiltinTheme("learnrobotics-dark")!;
const PALETTE_STYLESHEET = [
  buildBaseLayer(LEARNROBOTICS_LIGHT, LEARNROBOTICS_DARK),
  buildCatalogStylesheet(builtinThemes()),
].join("\n\n");

const fetchEnvironment = createServerFn({ method: "GET" }).handler(
  async (): Promise<Environment | undefined> => {
    const { getEnv } = await import("~/server/env");
    const { getEnvironment } = await import("@week0/utils/environment");
    try {
      return getEnvironment(getEnv());
    } catch {
      return undefined;
    }
  },
);

// Resolve the bundle manifest for the active channel at SSR time. The
// result is embedded as an inline `<script>` on the initial HTML so
// sessionStorage has `week0_bundles` populated before any client
// module runs - subsequent fetches construct content-addressed URLs
// inline (`/api/bundles/<kind>/<sha>/<file>`) without an extra round
// trip.
//
// Server-only: this function runs inside the Worker where it has a
// KV binding. Dropping below surfaces a plain JSON string the loader
// can serialize into the `<script>` body.
const fetchBundleManifest = createServerFn({ method: "GET" }).handler(
  async (): Promise<string | undefined> => {
    try {
      const { getEnv } = await import("~/server/env");
      const { kvFor } = await import("@week0/kv/worker");
      const env = getEnv();
      const channel = (env.BUNDLE_CHANNEL ?? "preview") as "preview" | "prod";
      const manifest = await kvFor(env.week0_kv).bundles.getManifest(channel);
      return JSON.stringify(manifest);
    } catch {
      // Don't block page SSR if KV is unseeded (common on first local
      // run before `just bundle-local`) - the client can retry via
      // /api/bundles/manifest and the error surfaces next to the
      // actual missing-dep site.
      return undefined;
    }
  },
);

const rootLog = logger.child({ scope: "route" });

// Render-time error reporter. Called from errorComponent on every route
// that bubbles up to __root - TanStack's generic "Error in route match:
// __root__" warning is deliberately vague about *where* it blew up, and
// we want the actual stack + the route id/pathname in logs, not just on
// the fallback page.
function reportRouteError(ctx: {
  error: unknown;
  side: "ssr" | "client";
  routeId?: string;
  pathname?: string;
  params?: Record<string, unknown>;
  search?: Record<string, unknown>;
}) {
  const { error, ...rest } = ctx;
  const err =
    error instanceof Error
      ? { message: error.message, stack: error.stack, name: error.name }
      : { message: String(error) };
  rootLog.error({ err, ...rest }, "route: unhandled error");
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charset: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "week0.dev" },
    ],
    links: [
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        href: plexSans400,
        crossorigin: "anonymous",
      },
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        href: plexSans600,
        crossorigin: "anonymous",
      },
      { rel: "stylesheet", href: styles },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      // LLM-friendly index of all lessons, per the llms.txt v2.1 convention.
      {
        rel: "describedby",
        href: absolutizeHref("/llms.txt"),
        type: "text/plain",
      },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(siteJsonLd(getUrlOrigin())),
      },
    ],
  }),
  beforeLoad: async () => {
    try {
      const [session, environment, bundleManifestJson] = await Promise.all([
        getSession(),
        fetchEnvironment(),
        fetchBundleManifest(),
      ]);
      return { session, environment, bundleManifestJson };
    } catch (err) {
      rootLog.error({ err }, "root: beforeLoad failed");
      throw err;
    }
  },
  component: RootDocument,
  notFoundComponent: () => (
    <ErrorPage
      code="404"
      title={m.error_404_title()}
      message={m.error_404_message()}
    />
  ),
  errorComponent: (props) => {
    const err = props.error as unknown;
    // Log first, then render. useMatch() gives us the match that
    // bubbled to __root - its `fullPath` and `params` narrow down
    // which route crashed much better than the generic warning.
    let routeId: string | undefined;
    let pathname: string | undefined;
    let params: Record<string, unknown> | undefined;
    let search: Record<string, unknown> | undefined;
    try {
      const router = useRouter();
      const match = useMatch({ strict: false });
      routeId = match()?.routeId;
      pathname = router.state.location.pathname;
      params = match()?.params as Record<string, unknown> | undefined;
      search = match()?.search as Record<string, unknown> | undefined;
    } catch {
      /* best-effort - if we're outside router context, skip */
    }
    reportRouteError({
      error: err,
      side: isServer ? "ssr" : "client",
      routeId,
      pathname,
      params,
      search,
    });

    const message =
      err instanceof Error
        ? err.message
        : typeof err === "string"
          ? err
          : undefined;
    const detail = err instanceof Error && err.stack ? err.stack : undefined;
    return (
      <ErrorPage
        code="500"
        title={m.error_500_title()}
        message={message ?? m.error_500_message_fallback()}
        detail={import.meta.env.DEV ? detail : undefined}
        action={
          <button
            type="button"
            onClick={() => window.location.reload()}
            class="rounded border border-background-offset px-4 py-2 text-sm hover:bg-background-offset"
          >
            {m.error_reload()}
          </button>
        }
      />
    );
  },
});

function RootDocument() {
  const ctx = Route.useRouteContext();

  // App-boot wiring for `@week0/offline`:
  //   1. Register the recording fetcher adapter so lesson recordings
  //      can resolve from IDB (hit) or the server fn (miss).
  //   2. Walk the lesson plan forward from the current location (or
  //      from the first lesson on the splash page) and warm bundle
  //      downloads at low priority. Subsequent high-priority fetches
  //      from a lesson route loader join the same in-flight Promise.
  onMount(() => {
    if (isServer) return;
    registerRecordingFetcher();
    offlinePrefetch.startBackgroundBundlePrefetch({
      ...prefetchContext({ priority: "low" }),
      fromLesson: currentLessonOrFirst(),
    });
  });

  // Server-side palette resolution:
  //   - Explicit `themeKind` ("light" | "dark") → SSR writes
  //     `[data-palette]` + class so first paint matches the user's
  //     choice. No flash.
  //   - `themeKind === null` (never set) → default to dark.
  //   - `themeKind === "system"` → SSR omits both attributes. The base
  //     layer in PALETTE_STYLESHEET paints via `prefers-color-scheme`;
  //     the client's `HtmlThemeClassSync` applies the favorite on
  //     hydration.
  const explicitKind = (): "light" | "dark" | null => {
    const stored = ctx().session?.themeKind;
    if (stored === "light" || stored === "dark") return stored;
    if (stored === "system") return null;
    return "dark";
  };
  const paletteId = (): string | null => {
    const kind = explicitKind();
    if (!kind) return null;
    const s = ctx().session;
    return resolvePaletteId({
      favoriteLight: s?.favoriteLightTheme ?? null,
      favoriteDark: s?.favoriteDarkTheme ?? null,
      effectiveKind: kind,
    });
  };

  return (
    <html
      lang={getLocale()}
      data-palette={paletteId() ?? undefined}
      class={explicitKind() ?? undefined}
    >
      <head>
        {/* Must run before any ESM module loads: Prism's auto-highlighter
            fires on DOMContentLoaded and will wipe SSR'd `<code
            class="language-…">` spans for any grammar whose component
            module hasn't finished loading yet (python, apl race-lose to
            java). Setting `window.Prism = { manual: true }` here makes
            Prism read `manual: true` during its own module init, so the
            auto-highlighter never schedules. Our `CodeTag` in
            `@week0/markdown/mdx-provider` still highlights
            explicitly. */}
        <script innerHTML="window.Prism={manual:true};" />
        {/* Prime sessionStorage with the bundle manifest before any
            client module loads - `~/lib/providers` reads it inline when
            constructing /api/bundles/<kind>/<sha>/<file> URLs. The
            embedded JSON is pure JSON.stringify of a Record<string,
            string> of short hex shas, so it's safe to inline. */}
        <Show when={ctx().bundleManifestJson}>
          {(json) => (
            <script
              // eslint-disable-next-line solid/no-innerhtml
              innerHTML={`(function(){try{sessionStorage.setItem('week0_bundles',${JSON.stringify(json())});}catch(e){}})();`}
            />
          )}
        </Show>
        <HydrationScript />
        <HeadContent />
        <style
          id="__learnrobotics-palette-vars__"
          // eslint-disable-next-line solid/no-innerhtml
          innerHTML={PALETTE_STYLESHEET}
        />
      </head>
      <body>
        <UserDataProvider session={() => ctx().session}>
          <HtmlThemeClassSync />
          <EnvironmentProvider environment={() => ctx().environment}>
            <EditorDataProvider>
              <ModalManagerProvider>
                <MdxAnchorOverrideContext.Provider value={Link}>
                  <TermsGate />
                  <Outlet />
                </MdxAnchorOverrideContext.Provider>
              </ModalManagerProvider>
            </EditorDataProvider>
          </EnvironmentProvider>
        </UserDataProvider>
        <Scripts />
      </body>
    </html>
  );
}

// Resolve the "start lesson" for the background prefetch walk. If the
// user landed on a lesson route (`/<locale>/units/<unit>/<chapter>/<lesson>`)
// use that; otherwise walk from the first lesson in the index for the
// active locale. Called on the client only (see onMount above).
function currentLessonOrFirst(): string {
  const locale = getLocale();
  const path = typeof window !== "undefined" ? window.location.pathname : "";
  // Strip the locale prefix (e.g. `/en` / `/pirate`) if present. The
  // router's basepath is the locale, so the lesson route lives under
  // `/<locale>/units/...` for localized URLs.
  const stripped = path.replace(new RegExp(`^/${locale}(?=/|$)`), "");
  const m = stripped.match(/^\/units\/([^/]+)\/([^/]+)\/([^/]+)/);
  if (m) {
    return `${m[1]!}/${m[2]!}/${m[3]!}`;
  }
  const index = content.index.get(locale);
  const first = index.units[0]?.chapters[0]?.lessons[0];
  return first?.id ?? "";
}

function HtmlThemeClassSync() {
  const { effectiveTheme, favoriteLight, favoriteDark } = useTheme();
  if (!isServer) {
    createEffect(() => {
      const id = resolvePaletteId({
        favoriteLight: favoriteLight(),
        favoriteDark: favoriteDark(),
        effectiveKind: effectiveTheme(),
      });
      applyPalette(id);
    });
  }
  return null;
}
