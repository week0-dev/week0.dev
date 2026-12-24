// Seed the local miniflare R2 bucket AND local miniflare KV with the
// current content-addressed artifacts. Called by `scripts/bundle-local.ts`
// as the final step.
//
// Inputs (resolved from argv):
//   --manifest <path>  JSON `{teavm, ristretto, jdk, "practice-field"}`
//                      with the shas each kind is seeded under. Written
//                      by the orchestrator in scripts/bundle-local.ts.
//   --skip-kv          Only seed R2, not KV (used in rare cases).
//   --skip-r2          Only seed KV, not R2 (ditto).
//
// Source bytes resolution:
//   - teavm: from packages/webassembly/teavm-compiler/dist/ (whatever
//     stage-teavm or build-teavm wrote there)
//   - ristretto: from packages/webassembly/runtime/dist/
//   - jdk/practice-field: from web/.cache/bundles/<kind>-<sha>.tar.gz
//     (populated by the orchestrator; cached across runs so re-seeds are
//     one-shot)
//
// All pushes go through `wrangler r2 object put --local --remote=false`
// and `wrangler kv key put --local` from `web/` so miniflare state lands
// under web/.wrangler/. Idempotent: miniflare overwrites existing keys.

import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { stat } from "node:fs/promises";
import {
  modelsGeneratedDir,
  pkgRoot,
  runtimeDistDir,
  teavmStageDir,
} from "../paths.ts";
import {
  MODEL_CONTENT_TYPE,
  R2_BUCKET,
  RUNTIME_GLUE,
  RUNTIME_WASM_CORES,
  TEAVM_FILES,
  modelsKey,
  ristrettoKey,
  runtimeBundleKey,
  runtimeContentType,
  teavmKey,
} from "../catalog.ts";
import {
  BUNDLE_KINDS,
  bundleChannelKey,
  type BundleKind,
} from "@week0/kv/keys";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "bundling:seed-local" });

type SeedManifest = Record<BundleKind, string>;

function webRoot(): string {
  return resolve(pkgRoot(), "..", "..", "web");
}

function cacheDir(): string {
  return join(webRoot(), ".cache", "bundles");
}

function parseArgs(): {
  manifestPath: string;
  skipKv: boolean;
  skipR2: boolean;
} {
  const argv = process.argv.slice(3);
  let manifestPath: string | undefined;
  let skipKv = false;
  let skipR2 = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--manifest") manifestPath = argv[++i];
    else if (a.startsWith("--manifest="))
      manifestPath = a.slice("--manifest=".length);
    else if (a === "--skip-kv") skipKv = true;
    else if (a === "--skip-r2") skipR2 = true;
  }
  if (!manifestPath) {
    throw new Error(
      "seed-local: --manifest <path> is required (bundle-local writes it).",
    );
  }
  return { manifestPath, skipKv, skipR2 };
}

function runWrangler(args: readonly string[]): Promise<void> {
  return new Promise((res, rej) => {
    const child = spawn("pnpm", ["exec", "wrangler", ...args], {
      cwd: webRoot(),
      stdio: "inherit",
    });
    child.on("exit", (code) => {
      if (code === 0) res();
      else rej(new Error(`wrangler ${args.join(" ")} exited ${code}`));
    });
    child.on("error", rej);
  });
}

async function putR2(
  key: string,
  file: string,
  contentType: string,
): Promise<void> {
  await runWrangler([
    "r2",
    "object",
    "put",
    `${R2_BUCKET}/${key}`,
    "--file",
    file,
    "--content-type",
    contentType,
    "--local",
  ]);
}

async function putKv(key: string, value: string): Promise<void> {
  await runWrangler([
    "kv",
    "key",
    "put",
    "--binding",
    "week0_kv",
    "--local",
    key,
    value,
  ]);
}

export async function seedLocal(): Promise<void> {
  const { manifestPath, skipKv, skipR2 } = parseArgs();
  const manifest = JSON.parse(
    await readFile(manifestPath, "utf8"),
  ) as SeedManifest;

  // Sanity-check the manifest is complete so a half-seed doesn't
  // confuse later debugging.
  for (const kind of BUNDLE_KINDS) {
    if (!manifest[kind]) {
      throw new Error(
        `seed-local: manifest missing sha for ${kind} - refuse to seed partial state.`,
      );
    }
  }

  if (!skipR2) {
    // teavm: four files under teavm/<sha>/
    const teavmDist = teavmStageDir();
    const teavmSha = manifest.teavm;
    for (const { name, contentType } of TEAVM_FILES) {
      const file = join(teavmDist, name);
      if (!existsSync(file)) {
        log.warn(
          `• teavm/${name}: not found at ${file} - stage-teavm or build-teavm didn't produce it`,
        );
        continue;
      }
      const key = teavmKey(teavmSha, name);
      log.info(`  put ${key}`);
      await putR2(key, file, contentType);
      const info = await stat(file);
      log.info(`  ok (${(info.size / 1024 / 1024).toFixed(1)} MiB staged)`);
    }

    // ristretto: the browser-served files in runtime/dist/ under ristretto/<sha>/
    const runtimeDist = runtimeDistDir();
    const ristrettoSha = manifest.ristretto;
    for (const name of [RUNTIME_GLUE, ...RUNTIME_WASM_CORES]) {
      const file = join(runtimeDist, name);
      if (!existsSync(file)) {
        log.warn(
          `• ristretto/${name}: not found at ${file} - build-ristretto or stage-ristretto didn't produce it`,
        );
        continue;
      }
      const key = ristrettoKey(ristrettoSha, name);
      log.info(`  put ${key}`);
      await putR2(key, file, runtimeContentType(name));
      const info = await stat(file);
      log.info(`  ok (${(info.size / 1024 / 1024).toFixed(1)} MiB staged)`);
    }

    // jdk/practice-field: one tarball each under <kind>/<sha>/bundle.tar.gz
    for (const kind of ["jdk", "practice-field"] as const) {
      const sha = manifest[kind];
      const file = join(cacheDir(), `${kind}-${sha}.tar.gz`);
      if (!existsSync(file)) {
        log.warn(
          `• ${kind}/${sha}: not found at ${file} - bundle-local didn't stage it`,
        );
        continue;
      }
      const key = runtimeBundleKey(kind, sha);
      log.info(`  put ${key}`);
      await putR2(key, file, "application/gzip");
      const info = await stat(file);
      log.info(`  ok (${(info.size / 1024 / 1024).toFixed(1)} MiB staged)`);
    }

    // models: every `.glb` in packages/models/generated/ under
    // models/<sha>/<name>.glb. Mirrors ristretto's per-file layout.
    const modelsDir = modelsGeneratedDir();
    const modelsSha = manifest.models;
    if (existsSync(modelsDir)) {
      const glbs = readdirSync(modelsDir).filter((n) => n.endsWith(".glb"));
      if (glbs.length === 0) {
        log.warn(
          `• models: ${modelsDir} has no .glb files - run \`pnpm --filter @week0/models build\``,
        );
      }
      for (const name of glbs) {
        const file = join(modelsDir, name);
        const key = modelsKey(modelsSha, name);
        log.info(`  put ${key}`);
        await putR2(key, file, MODEL_CONTENT_TYPE);
        const info = await stat(file);
        log.info(`  ok (${(info.size / 1024).toFixed(1)} KiB staged)`);
      }
    } else {
      log.warn(
        `• models/${modelsSha}: ${modelsDir} missing - bundle-local didn't stage models`,
      );
    }
  }

  if (!skipKv) {
    for (const kind of BUNDLE_KINDS) {
      const sha = manifest[kind];
      const key = bundleChannelKey("preview", kind);
      log.info(`  kv put ${key} = ${sha}`);
      await putKv(key, sha);
    }
  }
}
