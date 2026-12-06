import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/solid-start/plugin/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import solid from "vite-plugin-solid";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import mdx from "@mdx-js/rollup";
import { gfmFootnote } from "micromark-extension-gfm-footnote";
import { gfmStrikethrough } from "micromark-extension-gfm-strikethrough";
import { gfmTable } from "micromark-extension-gfm-table";
import { gfmTaskListItem } from "micromark-extension-gfm-task-list-item";
import {
  gfmFootnoteFromMarkdown,
  gfmFootnoteToMarkdown,
} from "mdast-util-gfm-footnote";
import {
  gfmStrikethroughFromMarkdown,
  gfmStrikethroughToMarkdown,
} from "mdast-util-gfm-strikethrough";
import {
  gfmTableFromMarkdown,
  gfmTableToMarkdown,
} from "mdast-util-gfm-table";
import {
  gfmTaskListItemFromMarkdown,
  gfmTaskListItemToMarkdown,
} from "mdast-util-gfm-task-list-item";
import { mdRaw } from "./vite-plugins/md-raw";

// Hand-picked GFM subset: tables, strikethrough, task lists, footnotes.
// Explicitly omits `gfm-autolink-literal`, which would turn any bare URL
// in prose into a clickable link — undesirable for lesson text where
// URLs often appear as examples, not navigation targets. If you want
// autolinks back later, add `gfmAutolinkLiteral()` to the micromark list
// and `gfmAutolinkLiteralFromMarkdown`/`-ToMarkdown` to the mdast lists.
// `gfm-tagfilter` is deliberately omitted: it sanitizes micromark's raw
// HTML output, but MDX turns raw HTML into JSX before that path runs, so
// the extension is a no-op in this pipeline.
function remarkGfmNoAutolinks(
  this: { data: () => Record<string, unknown[]> },
) {
  const data = this.data();
  const push = (field: string, value: unknown) => {
    const list = (data[field] ??= []) as unknown[];
    list.push(value);
  };
  push("micromarkExtensions", gfmFootnote());
  push("micromarkExtensions", gfmStrikethrough());
  push("micromarkExtensions", gfmTable());
  push("micromarkExtensions", gfmTaskListItem());
  push("fromMarkdownExtensions", gfmFootnoteFromMarkdown());
  push("fromMarkdownExtensions", gfmStrikethroughFromMarkdown());
  push("fromMarkdownExtensions", gfmTableFromMarkdown());
  push("fromMarkdownExtensions", gfmTaskListItemFromMarkdown());
  push("toMarkdownExtensions", gfmFootnoteToMarkdown());
  push("toMarkdownExtensions", gfmStrikethroughToMarkdown());
  push("toMarkdownExtensions", gfmTableToMarkdown());
  push("toMarkdownExtensions", gfmTaskListItemToMarkdown());
}
import { watchContent } from "./vite-plugins/watch-content";
import { lessonSizeManifest } from "./vite-plugins/lesson-size-manifest";

export default defineConfig({
  // BetterAuth is configured against http://localhost:5173 — pin the dev
  // server so cookies/redirects work. If 5173 is taken, fail fast rather
  // than silently drift to 5174 and break login.
  server: {
    port: 5173,
    strictPort: true,
  },
  assetsInclude: ["**/*.md"],
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tanstackStart({ customViteSolidPlugin: true }),
    mdRaw(),
    watchContent(),
    lessonSizeManifest(),
    {
      enforce: "pre",
      ...mdx({
        jsx: true,
        providerImportSource: "@learnrobotics/markdown/mdx-provider",
        remarkPlugins: [remarkGfmNoAutolinks],
      }),
    },
    solid({ ssr: true, extensions: [".mdx"] }),
    tailwindcss(),
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/paraglide",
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
    }),
    VitePWA({
      // injectManifest mode: we own the SW source (src/offline/sw.ts) and
      // use Workbox's own strategies/routing/expiration modules there.
      // Precache is intentionally narrow — static icons + manifest only —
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
      "@learnrobotics/db",
      "@learnrobotics/editor",
      "@learnrobotics/events",
      "@learnrobotics/markdown",
      "@learnrobotics/ui",
      "@learnrobotics/vfs",
      "@learnrobotics/workbench",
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
