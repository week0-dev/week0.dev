import type { IConfiguration } from "dependency-cruiser";

// Collapses every workspace package, web/*, scripts/*, and content/* into a
// single node so module-level views aggregate at the workspace boundary.
export const MODULE_COLLAPSE =
  "^packages/[^/]+|^web|^scripts|^content|node_modules/(?:@[^/]+/[^/]+|[^/]+)";

export const baseConfig: IConfiguration = {
  forbidden: [
    {
      name: "no-circular",
      severity: "warn",
      comment:
        "This dependency is part of a circular relationship. You might want to revise " +
        "your solution (i.e. use dependency inversion, make sure the modules have a single responsibility).",
      from: {},
      to: { circular: true },
    },
    {
      name: "no-orphans",
      severity: "warn",
      comment:
        "This is an orphan module - it's likely not used (anymore?). Either use it or remove it.",
      from: {
        orphan: true,
        pathNot: [
          "(^|/)[.][^/]+[.](?:js|cjs|mjs|ts|cts|mts|json)$", // dot files
          "[.]d[.]ts$",
          "(^|/)tsconfig[.]json$",
          "(^|/)(?:babel|webpack|vite|vitest|rollup|tsup|storybook|drizzle|eslint|prettier|tailwind|postcss|wrangler)[.]config[.](?:js|cjs|mjs|ts|cts|mts|json)$",
          "(^|/)[^/]*\\.stories\\.(?:js|mjs|cjs|jsx|ts|mts|cts|tsx|mdx)$",
          "(^|/)[^/]*\\.generated\\.(?:ts|tsx|js|mjs|cjs)$",
        ],
      },
      to: {},
    },
    {
      name: "no-deprecated-core",
      severity: "warn",
      comment:
        "A module depends on a node core module that has been deprecated. Find an alternative.",
      from: {},
      to: {
        dependencyTypes: ["core"],
        path: [
          "^v8/tools/codemap$",
          "^v8/tools/consarray$",
          "^v8/tools/csvparser$",
          "^v8/tools/logreader$",
          "^v8/tools/profile_view$",
          "^v8/tools/profile$",
          "^v8/tools/SourceMap$",
          "^v8/tools/splaytree$",
          "^v8/tools/tickprocessor-driver$",
          "^v8/tools/tickprocessor$",
          "^node-inspect/lib/_inspect$",
          "^node-inspect/lib/internal/inspect_client$",
          "^node-inspect/lib/internal/inspect_repl$",
          "^async_hooks$",
          "^punycode$",
          "^domain$",
          "^constants$",
          "^sys$",
          "^_linklist$",
          "^_stream_wrap$",
        ],
      },
    },
    {
      name: "not-to-deprecated",
      severity: "warn",
      comment:
        "This module uses a (version of an) npm module that has been deprecated.",
      from: {},
      to: { dependencyTypes: ["deprecated"] },
    },
    {
      name: "no-non-package-json",
      severity: "error",
      comment:
        "This module depends on an npm package that isn't in the 'dependencies' section of your package.json.",
      from: {},
      to: { dependencyTypes: ["npm-no-pkg", "npm-unknown"] },
    },
    {
      name: "not-to-unresolvable",
      severity: "error",
      comment:
        "This module depends on a module that cannot be found ('resolved to disk').",
      from: {},
      to: {
        couldNotResolve: true,
        // Virtual/ambient schemes the Workers + Vite toolchains inject
        // that don't live on disk, plus Vite's `?query` import variants
        // (`?url`, `?raw`, `?week0-binary`, ...) which the resolver doesn't
        // follow. Not real resolution failures.
        pathNot: ["^cloudflare:", "^virtual:", "^node:", "\\?[a-z][a-z0-9-]*$"],
      },
    },
    {
      name: "no-duplicate-dep-types",
      severity: "warn",
      comment:
        "This module depends on an external npm package that occurs more than once in your package.json (e.g. both devDependencies and dependencies).",
      from: {},
      to: {
        moreThanOneDependencyType: true,
        dependencyTypesNot: ["type-only"],
      },
    },
    {
      name: "not-to-spec",
      severity: "error",
      comment:
        "This module depends on a spec (test) file. Factor shared helpers out into a utility or mock.",
      from: {},
      to: {
        path: "[.](?:spec|test)[.](?:js|mjs|cjs|jsx|ts|mts|cts|tsx)$",
      },
    },
    {
      name: "not-to-dev-dep",
      severity: "error",
      comment:
        "This module depends on an npm package from 'devDependencies'. If it ships to production, move the dep to 'dependencies'.",
      from: {
        path: "^(packages)/",
        pathNot: [
          "[.](?:spec|test)[.](?:js|mjs|cjs|jsx|ts|mts|cts|tsx)$",
          "[.]stories[.](?:js|mjs|cjs|jsx|ts|mts|cts|tsx|mdx)$",
          "(^|/)(?:vite|vitest|rollup|tsup|storybook|drizzle|eslint|prettier|tailwind|postcss|wrangler)[.]config[.](?:js|cjs|mjs|ts|cts|mts)$",
          "(^|/)scripts/",
          "(^|/)bin/",
          "(^|/)\\.storybook/",
        ],
      },
      to: {
        dependencyTypes: ["npm-dev"],
        dependencyTypesNot: ["type-only"],
        pathNot: ["node_modules/@types/"],
      },
    },
    {
      name: "optional-deps-used",
      severity: "info",
      comment:
        "This module depends on an npm package declared as an optional dependency.",
      from: {},
      to: { dependencyTypes: ["npm-optional"] },
    },
    {
      name: "peer-deps-used",
      severity: "warn",
      comment:
        "This module depends on an npm package declared as a peer dependency.",
      from: {},
      to: { dependencyTypes: ["npm-peer"] },
    },
  ],
  options: {
    doNotFollow: {
      path: ["node_modules"],
    },
    exclude: {
      path: [
        "(^|/)node_modules/",
        "(^|/)dist/",
        "(^|/)storybook-static/",
        "(^|/)\\.wrangler/",
        "(^|/)\\.cache/",
        "(^|/)\\.turbo/",
        "(^|/)\\.output/",
        "(^|/)\\.vercel/",
        "(^|/)coverage/",
        // This package's own tooling isn't part of the app dep graph.
        "(^|/)packages/dep-graph/",
        "web/src/paraglide/",
        "\\.generated\\.(?:ts|tsx|js|mjs|cjs)$",
        // Codegen outputs — not part of the authored dep graph.
        "(^|/)generated/",
      ],
    },
    combinedDependencies: true,
    // Keep the graph to first-party code. Drops node builtins, `cloudflare:*`
    // Workers virtuals, Vite `?query` imports, and every npm external.
    includeOnly: ["^(packages|web|scripts|content)/"],
    tsConfig: {
      fileName: "web/tsconfig.json",
    },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      mainFields: ["module", "main", "types", "typings"],
      extensions: [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".d.ts"],
    },
    skipAnalysisNotInRules: false,
    reporterOptions: {
      // Full file-level view — only collapse node_modules, keep every source
      // module as its own node so the graph is explorable.
      dot: {
        collapsePattern: "node_modules/(?:@[^/]+/[^/]+|[^/]+)",
      },
      // Architecture view — collapse each workspace package and web/scripts
      // into a single node. Used by the mermaid overview.
      archi: {
        collapsePattern:
          "^packages/[^/]+|^web(/.+)?|^scripts(/.+)?|node_modules/(?:@[^/]+/[^/]+|[^/]+)",
      },
      // Mermaid reporter only supports `minify`. Overview collapse is passed
      // at the cruise level via `--collapse` in bin/run.ts so each workspace
      // package becomes one node.
      mermaid: {
        minify: false,
      },
      text: {
        highlightFocused: true,
      },
    },
  },
};
