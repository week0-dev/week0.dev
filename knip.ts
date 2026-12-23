import type { KnipConfig } from "knip";

const config: KnipConfig = {
  // this analyzes package exports, good since we want to keep package surface areas simple
  includeEntryExports: true,

  ignore: [
    "crates/**",
    "vendor/**",
    "docs/agent-output/**",
    "packages/i18n/src/generated/messages/**",
    "packages/themes/src/vendored/solid-color/**",
    // WIP animation POC; subpath removed, keep files for experimentation.
    "packages/animations/src/robot/poc/**",
    // Codegen outputs; regenerated, not hand-edited.
    "**/*.generated.{ts,tsx,js,mjs}",
    // Storybook stories: file-discovered by Storybook, not by import.
    // `includeEntryExports: true` would otherwise flag every story as unused.
    "**/*.stories.{ts,tsx,mdx}",
  ],

  // External binaries invoked from TS commands.
  ignoreBinaries: ["gradle", "wrangler"],

  workspaces: {
    ".": {
      entry: ["scripts/*.ts"],
    },
    web: {
      entry: [
        // TanStack Start file-based router: every route is a real entry.
        "src/routes/**/*.{ts,tsx}",
        "vite-plugins/**/*.ts",
        ".storybook/{main,manager,preview}.{ts,tsx}",
        "e2e/**/*.spec.ts",
        "tests/**/*.test.ts",
      ],
    },
    "packages/alu-74181": {
      entry: ["scripts/*.ts"],
    },
    "packages/bundling": {
      entry: ["src/commands/*.ts"],
    },
    "packages/icons": {
      // generate.ts resolves icons via `require.resolve(\`solid-icons/${from}\`)`,
      // a dynamic path Knip can't trace statically.
      ignoreDependencies: ["solid-icons"],
    },
    "packages/ts-ebml": {
      // buffer + events are intentional browser polyfills (ts-ebml uses
      // Node's Buffer + EventEmitter). Knip sees them as Node builtins
      // and would otherwise flag the package.json deps as unused.
      ignoreDependencies: ["buffer", "events"],
    },
    "packages/*": {},
    "packages/webassembly/*": {},
    content: {
      // Lesson MDX files consume components from @week0/markdown, @week0/ui,
      // etc. Without these entries knip can't see those symbols as used.
      entry: ["lib/index.ts", "**/*.mdx"],
    },
  },
};

export default config;
