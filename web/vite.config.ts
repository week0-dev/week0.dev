import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/solid-start/plugin/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import solid from "vite-plugin-solid";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { i18nVitePlugin } from "@week0/i18n/vite";
import { mdRaw, mdxVitePlugin } from "@week0/markdown/vite";
import { watchContent } from "./vite-plugins/watch-content";
import { lessonManifest } from "./vite-plugins/lesson-manifest";
import { binaryInline } from "./vite-plugins/binary-inline";
import { contentLastmod } from "./vite-plugins/content-lastmod";

export default defineConfig({
  // BetterAuth is configured against http://localhost:5173 - pin the dev
  // server so cookies/redirects work. If 5173 is taken, fail fast rather
  // than silently drift to 5174 and break login.
  server: {
    port: 5173,
    strictPort: true,
  },
  assetsInclude: ["**/*.md"],
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tanstackStart(),
    mdRaw(),
    binaryInline(),
    watchContent(),
    lessonManifest(),
    contentLastmod(),
    mdxVitePlugin(),
    solid({ ssr: true, extensions: [".mdx"] }),
    tailwindcss(),
    i18nVitePlugin(),
    VitePWA({
      // injectManifest mode: we own the SW source (src/offline/sw.ts) and
      // use Workbox's own strategies/routing/expiration modules there.
      // Precache is intentionally narrow - static icons + manifest only -
      // so the install doesn't pull 10s of MB of lesson/Monaco/wasm up
      // front. Everything else streams into runtime caches on demand.
      strategies: "injectManifest",
      srcDir: "src/offline",
      filename: "sw.ts",
      registerType: "autoUpdate",
      injectRegister: "auto",
      injectManifest: {
        globPatterns: ["manifest.webmanifest", "favicon.ico", "pwa-*.png"],
        maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
      },
      manifest: {
        name: "week0.dev",
        short_name: "week0.dev",
        description: "Learn robotics in the browser.",
        theme_color: "#121212",
        background_color: "#fffbfc",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "~": "/src",
    },
  },
  worker: {
    // The code-runner worker uses dynamic imports (bundle staging lazy-loads
    // preview2-shim/filesystem); Rollup refuses IIFE/UMD for code-splitting.
    format: "es",
  },
  optimizeDeps: {
    // libavoid-js and prettier-plugin-java ship a WASM file next to
    // their JS and resolve it via
    // `new URL("./<name>.wasm", import.meta.url)`. Pre-bundling moves
    // the JS into sb-vite/deps/ (or .vite/deps/) but doesn't copy the
    // WASM, so the runtime fetch 404s. Serving the package as-is keeps
    // import.meta.url anchored to node_modules where the WASM lives.
    exclude: [
      "solid-icons",
      "solid-icons/md",
      "solid-icons/ai",
      "libavoid-js",
      "prettier-plugin-java",
    ],
  },
  ssr: {
    noExternal: [
      "solid-icons",
      "@week0/db",
      "@week0/editor",
      "@week0/events",
      "@week0/i18n",
      "@week0/markdown",
      "@week0/ui",
      "@week0/vfs",
      "@week0/workbench",
    ],
  },
  environments: {
    ssr: {
      optimizeDeps: {
        exclude: ["solid-icons", "solid-icons/md", "solid-icons/ai"],
      },
    },
  },
});
