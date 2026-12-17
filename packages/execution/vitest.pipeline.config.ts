// End-to-end pipeline tests, Node mode.
//
// The core execution package is runtime-agnostic (no DOM, no Worker
// types) - tests exercise it from Node by reading teavm/ristretto bytes
// off disk via @week0/execution/node/fixtures/providers and the JDK
// tarball from <repo>/web/.cache/bundles/ (same cache `just
// seed-local-r2` populates).
//
// Why aliases: preview2-shim's exports map wins the "node" condition
// before "browser" in Node runtime, so vitest's `resolve.conditions`
// can't flip it. We alias `@bytecodealliance/preview2-shim/*` directly
// to the browser variant on disk - same bytes the production Web
// Worker gets.
//
//   pnpm --filter @week0/execution test:pipeline
//   pnpm --filter @week0/execution test:bench

import { createRequire } from "node:module";
import path from "node:path";
import { defineConfig } from "vitest/config";

const require = createRequire(import.meta.url);

// Resolve one of the exports to find the shim's on-disk nodejs dir,
// then swap to browser. Works regardless of pnpm version / hoist shape.
const nodejsFilesystem =
  require.resolve("@bytecodealliance/preview2-shim/filesystem");
const browserDir = path
  .dirname(nodejsFilesystem)
  .replace(/\/nodejs$/, "/browser");

export default defineConfig({
  resolve: {
    alias: [
      // Alias the package root to the browser barrel. Its exports
      // (cli, clocks, filesystem, io, …) are internal relative
      // imports, so this one alias pins every subpath the shim uses
      // internally - including the WASI resource types that must be
      // consistent between filesystem + io + cli (otherwise
      // `Resource error: Not a valid "InputStream" resource`).
      {
        find: /^@bytecodealliance\/preview2-shim$/,
        replacement: `${browserDir}/index.js`,
      },
      // The shim's `./filesystem` subpath also needs direct aliasing
      // because our code imports it directly; same-dir browser
      // variant keeps InMemoryFilesystemAdapter in scope.
      {
        find: "@bytecodealliance/preview2-shim/filesystem",
        replacement: `${browserDir}/filesystem.js`,
      },
    ],
  },
  test: {
    environment: "node",
    include: [
      "node/tests/pipeline.test.ts",
      "node/tests/session-reuse.test.ts",
      "node/tests/stdin.test.ts",
      "node/tests/stdio-fd-intrinsics.test.ts",
      "node/tests/practice-field-intrinsic.test.ts",
      "node/tests/symbols-pipeline.test.ts",
      "node/tests/scanner.test.ts",
      "node/tests/scanner-stdin-repro.test.ts",
      "node/tests/wpilib/wpilib-pipeline.test.ts",
    ],
    testTimeout: 180_000,
    hookTimeout: 180_000,
    // Force the shim through Vite's module graph so our `resolve.alias`
    // applies to node_modules imports too - otherwise Node's native
    // resolver would pick the "node" condition in the shim's exports
    // map and ignore the alias.
    server: {
      deps: {
        inline: [/@bytecodealliance\/preview2-shim/],
      },
    },
  },
});
