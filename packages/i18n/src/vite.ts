// Dev-mode Vite plugin that regenerates `src/generated/` on message
// edits. Not strictly required - a fresh clone works off the committed
// generated output - but keeps the HMR loop for authors editing
// `messages/{en,pirate}.json` without running a sidecar codegen watcher.
//
// web/vite.config.ts registers this; the canonical `outdir` and route
// config live here.

import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, "..");

export function i18nVitePlugin() {
  return paraglideVitePlugin({
    project: resolve(pkgRoot, "project.inlang"),
    outdir: resolve(pkgRoot, "src/generated"),
    outputStructure: "message-modules",
    emitTsDeclarations: true,
    cookieName: "PARAGLIDE_LOCALE",
    strategy: ["url", "cookie", "preferredLanguage", "baseLocale"],
    routeStrategies: [
      { match: "/llms.txt", exclude: true },
      { match: "/sitemap.xml", exclude: true },
      { match: "/robots.txt", exclude: true },
      // `/og/<kind>/<hash>.png` serves binary PNGs; locale prefix
      // would be noise.
      { match: "/og/", exclude: true },
    ],
    urlPatterns: [
      {
        pattern: "/:path(.*)?",
        localized: [
          ["pirate", "/pirate/:path(.*)?"],
          ["en", "/en/:path(.*)?"],
        ],
      },
    ],
  });
}
