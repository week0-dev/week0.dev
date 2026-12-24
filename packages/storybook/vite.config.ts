import { defineConfig } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import solid from "vite-plugin-solid";
import tailwindcss from "@tailwindcss/vite";
import { i18nVitePlugin } from "@week0/i18n/vite";
import { mdRaw, mdxVitePlugin } from "@week0/markdown/vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const webSrc = path.resolve(here, "../../web/src");

// Minimal Vite config for Storybook. Deliberately excludes the Workers /
// SSR / PWA stack that lives in web/vite.config.ts (tanstackStart,
// cloudflare, VitePWA, watchContent, lessonManifest, ...) — Storybook
// doesn't need them and they break the build when active.
export default defineConfig({
  resolve: {
    // preview.tsx imports `~/styles.css`; the palette + Tailwind @source
    // globs still live under web/ for now, so point the alias at that tree.
    alias: {
      "~": webSrc,
    },
  },
  plugins: [
    // Web's server code (reachable transitively from app-level stories
    // via @week0/db session providers) imports Workers virtuals, TanStack
    // Start server functions, and other runtime-only modules. Stub them
    // all to a Proxy — stories never execute these paths, but Rollup
    // still needs the imports to resolve during the preview build.
    (() => {
      const STUB_PREFIXES = ["cloudflare:"];
      const STUB_MODULES = new Set([
        "@tanstack/solid-start/server",
        "@tanstack/start-server-core",
      ]);
      return {
        name: "stub-server-only",
        enforce: "pre" as const,
        resolveId(source: string) {
          const prefixed = STUB_PREFIXES.some((p) => source.startsWith(p));
          if (prefixed || STUB_MODULES.has(source)) return "\0stub:server-only";
          return null;
        },
        load(id: string) {
          if (id !== "\0stub:server-only") return null;
          return "const trap = new Proxy(() => trap, { get() { return trap; }, apply() { throw new Error('server-only module accessed in Storybook'); } }); export default trap; export const env = trap;";
        },
      };
    })(),
    mdRaw(),
    mdxVitePlugin(),
    solid({ extensions: [".mdx"] }),
    tailwindcss(),
    i18nVitePlugin(),
  ],
});
