import { fileURLToPath } from "node:url";
import { dirname, resolve as resolvePath } from "node:path";
import type { Plugin } from "vite";

// Workspace packages are resolved via pnpm symlinks in `node_modules`.
// Vite's default watcher is scoped to `web/`, so edits under the real
// `/content`, `/packages/ui`, `/packages/vfs`, etc. don't trigger HMR or
// re-run the `import.meta.glob` calls in `content/lib/index-builder.ts`.
// Add each directory to chokidar explicitly.
const WATCHED_DIRS = [
  "../../content",
  "../../packages/ui",
  "../../packages/vfs",
  "../../packages/editor",
  "../../packages/i18n/src/generated",
];

export function watchContent(): Plugin {
  const here = dirname(fileURLToPath(import.meta.url));
  const dirs = WATCHED_DIRS.map((rel) => resolvePath(here, rel));
  return {
    name: "watch-content",
    apply: "serve",
    configureServer(server) {
      for (const dir of dirs) server.watcher.add(dir);
    },
  };
}
