// Programmatic paraglide compile. Mirrors the dev-mode Vite plugin so
// `just codegen` on a fresh clone populates src/generated/ without
// needing `pnpm dev` to run. Generated output is committed; only
// genuine message edits should produce a diff.

import { compile } from "@inlang/paraglide-js";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { rmSync } from "node:fs";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "i18n:compile" });

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const outdir = resolve(root, "src/generated");

await compile({
  project: resolve(root, "project.inlang"),
  outdir,
  outputStructure: "message-modules",
  emitTsDeclarations: true,
  cookieName: "PARAGLIDE_LOCALE",
  strategy: ["url", "cookie", "preferredLanguage", "baseLocale"],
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

// Paraglide writes a `*`-everything .gitignore and .prettierignore into
// the outdir so consumers don't track its output. We want the opposite:
// the generated files are committed (mirrors @week0/metadata's
// `lesson-ids.generated.ts`) so fresh clones typecheck without codegen.
for (const name of [".gitignore", ".prettierignore"]) {
  rmSync(resolve(outdir, name), { force: true });
}

log.info("paraglide compiled");
