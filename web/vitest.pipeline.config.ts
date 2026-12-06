// Pipeline test runs under vitest's browser mode (Playwright + Chromium).
// The production surface is a browser Web Worker — testing in a real
// browser means Vite resolves preview2-shim, @learnrobotics/runtime, and
// @learnrobotics/teavm-compiler the exact same way the worker bundle
// does: single module graph, "browser" export condition, no resolver
// gymnastics.
//
// The disk-cached JDK tarball is served via a one-off dev-server plugin
// at `/__fixtures__/jdk.tar.gz` — same shape as the real
// /api/bundles/jdk/:pin endpoint (plain GET returning a gzipped tar),
// but sourced locally so the test doesn't need network or
// preview.week0.dev. Run `pnpm --filter learnrobotics-web
// test:pipeline` once online to populate web/.cache/bundles/.

import { defineConfig, type Plugin } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(here, ".cache", "bundles");

function jdkFixturePlugin(): Plugin {
  const prefix = "/__fixtures__/jdk/";
  return {
    name: "pipeline-test-jdk-fixture",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith(prefix)) return next();
        const pin = decodeURIComponent(req.url.slice(prefix.length));
        if (!/^[a-zA-Z0-9._-]{1,128}$/.test(pin)) {
          res.statusCode = 400;
          res.end("invalid pin");
          return;
        }
        const filePath = path.join(CACHE_DIR, `jdk-${pin}.tar.gz`);
        if (!existsSync(filePath)) {
          res.statusCode = 404;
          res.end(
            `JDK fixture not cached at ${filePath}. Populate web/.cache/bundles/ first (run the Node pipeline test once, or copy from CI).`,
          );
          return;
        }
        const bytes = await readFile(filePath);
        res.setHeader("content-type", "application/gzip");
        res.setHeader("content-length", String(bytes.byteLength));
        res.end(bytes);
      });
    },
  };
}

export default defineConfig({
  plugins: [jdkFixturePlugin()],
  resolve: {
    alias: {
      "~": path.join(here, "src"),
    },
  },
  test: {
    include: [
      "tests/pipeline.test.ts",
      "tests/session-reuse.test.ts",
      "tests/stdin.test.ts",
    ],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      instances: [{ browser: "chromium" }],
    },
  },
});
