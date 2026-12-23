import { createRouter as createTanStackRouter } from "@tanstack/solid-router";
import { routeTree } from "./routeTree.gen";
import { reqLocale } from "@week0/i18n/server";

export function getRouter() {
  // Paraglide owns the locale prefix (/en, /pirate). On the server the
  // middleware delocalizes the URL before TanStack sees it; on the client
  // we tell TanStack the current locale IS the basepath so route matching
  // ignores it. Keeps server and client in agreement during hydration.
  //
  // `reqLocale()` from `@week0/i18n/server` is the escape hatch for the
  // few call sites outside a Solid component scope (this one and the
  // `head: () => ...` callbacks). See packages/i18n/src/server.ts.
  return createTanStackRouter({
    routeTree,
    basepath: `/${reqLocale()}`,
    defaultPreload: "intent",
    scrollRestoration: true,
  });
}

declare module "@tanstack/solid-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
