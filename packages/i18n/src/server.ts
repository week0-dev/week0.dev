// Server-only / non-component access. Imports from this subpath signal
// at the call site "I am outside a Solid component scope." Three roles:
//
//   1. paraglideMiddleware - installs the per-request ALS; wrapped once
//      in the Worker fetch entry.
//   2. reqLocale() - the one way non-component server code reads the
//      current request's locale. Covers route handlers (llms.txt,
//      sitemap.xml), the router basepath (runs on both sides, always
//      inside a request/navigation), and TanStack `head: () => ...`
//      callbacks.
//   3. localizedPath() - explicit-locale path localizer. Server code
//      composes it with reqLocale(). No ambient "current locale"
//      shortcut - caller spells it out.

import {
  getLocale as paraglideGetLocale,
  localizeHref as paraglideLocalizeHref,
  type Locale,
} from "./generated/runtime.js";
export { paraglideMiddleware } from "./generated/server.js";

export function reqLocale(): Locale {
  return paraglideGetLocale();
}

export function localizedPath(path: string, locale: Locale): string {
  return paraglideLocalizeHref(path, { locale });
}
