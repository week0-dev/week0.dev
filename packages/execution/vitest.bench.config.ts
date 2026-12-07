// Full-pipeline bench. Shares the preview2-shim browser-alias trick
// with vitest.pipeline.config.ts but targets only the bench file so
// `pnpm test:pipeline` stays fast.

import { createRequire } from "node:module";
import path from "node:path";
import { defineConfig } from "vitest/config";

const require = createRequire(import.meta.url);
const nodejsFilesystem =
  require.resolve("@bytecodealliance/preview2-shim/filesystem");
const browserDir = path
  .dirname(nodejsFilesystem)
  .replace(/\/nodejs$/, "/browser");

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@bytecodealliance\/preview2-shim$/,
        replacement: `${browserDir}/index.js`,
      },
      {
        find: "@bytecodealliance/preview2-shim/filesystem",
        replacement: `${browserDir}/filesystem.js`,
      },
    ],
  },
  test: {
    environment: "node",
    include: ["node/tests/pipeline-bench.test.ts"],
    testTimeout: 600_000,
    hookTimeout: 600_000,
    server: {
      deps: {
        inline: [/@bytecodealliance\/preview2-shim/],
      },
    },
  },
});
