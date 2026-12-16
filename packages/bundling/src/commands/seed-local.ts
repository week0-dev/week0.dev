// Seed the local miniflare R2 bucket (web/.wrangler/state/v3/r2/) with
// the pinned runtime bundles, so `pnpm --filter week0-web dev`
// can serve them through the `env.R2` binding without hitting the real
// Cloudflare R2 over the network.
//
// For each entry in RUNTIME_BUNDLES:
//   1. Ensure the tarball is cached at web/.cache/bundles/<kind>-<pin>.tar.gz.
//      Fetch from the preview deployment if missing.
//   2. `wrangler r2 object put ... --local --remote=false` from the web/
//      directory so miniflare state lands under web/.wrangler/.
//
// Idempotent: miniflare just overwrites if the key already exists.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pkgRoot, runtimeDistDir, teavmStageDir } from "../paths.ts";
import {
  R2_BUCKET,
  runtimeBundleKey,
  runtimeContentType,
  runtimeKey,
  RUNTIME_BUNDLES,
  RUNTIME_WASM_CORES,
  TEAVM_FILES,
  teavmKey,
} from "../catalog.ts";

const PREVIEW_HOST = "https://preview.week0.dev";

function webRoot(): string {
  // packages/bundling → repo-root/web
  return resolve(pkgRoot(), "..", "..", "web");
}

function cacheDir(): string {
  return join(webRoot(), ".cache", "bundles");
}

function cachePath(kind: string, pin: string): string {
  return join(cacheDir(), `${kind}-${pin}.tar.gz`);
}

async function ensureCached(kind: string, pin: string): Promise<string> {
  const path = cachePath(kind, pin);
  if (existsSync(path)) {
    const info = await stat(path);
    console.log(
      `• ${kind}/${pin}: using cached ${Math.round(info.size / 1024 / 1024)} MiB`,
    );
    return path;
  }
  const url = `${PREVIEW_HOST}/api/bundles/${encodeURIComponent(kind)}/${encodeURIComponent(pin)}`;
  console.log(`• ${kind}/${pin}: downloading from ${url}`);
  const resp = await fetch(url, { redirect: "follow" });
  if (!resp.ok) {
    throw new Error(`fetch ${url} failed: ${resp.status} ${resp.statusText}`);
  }
  const bytes = new Uint8Array(await resp.arrayBuffer());
  await mkdir(cacheDir(), { recursive: true });
  await writeFile(path, bytes);
  console.log(
    `  cached ${Math.round(bytes.byteLength / 1024 / 1024)} MiB → ${path}`,
  );
  return path;
}

function runWrangler(args: readonly string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("pnpm", ["exec", "wrangler", ...args], {
      cwd: webRoot(),
      stdio: "inherit",
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`wrangler ${args.join(" ")} exited ${code}`));
    });
    child.on("error", reject);
  });
}

async function putLocal(
  bucket: string,
  key: string,
  file: string,
  contentType: string,
): Promise<void> {
  // Wrangler accepts the key as `<bucket>/<key>` for `r2 object put`.
  // --local on its own writes to miniflare state only; --remote would be
  // the real-R2 target.
  await runWrangler([
    "r2",
    "object",
    "put",
    `${bucket}/${key}`,
    "--file",
    file,
    "--content-type",
    contentType,
    "--local",
  ]);
}

export async function seedLocal(): Promise<void> {
  console.log(
    `Seeding local R2 bucket ${R2_BUCKET} with ${RUNTIME_BUNDLES.length} runtime bundle(s) + teavm + ristretto artifacts.`,
  );

  for (const bundle of RUNTIME_BUNDLES) {
    const file = await ensureCached(bundle.kind, bundle.pin);
    const key = runtimeBundleKey(bundle.kind, bundle.pin);
    console.log(`  put ${key}`);
    await putLocal(R2_BUCKET, key, file, "application/gzip");
    const info = await stat(file);
    console.log(`  ok (${Math.round(info.size / 1024 / 1024)} MiB staged)`);
  }

  // TeaVM artifacts live at `teavm/<pin>/<file>` in R2 (flat layout, not
  // under `bundles/`). Source of truth on disk is
  // `packages/webassembly/teavm-compiler/dist/`, populated by either
  // `build-teavm` or `stage-teavm`. If the dist hasn't been populated yet,
  // skip with a hint rather than failing the whole seed — the dev who
  // just cloned can `just stage-teavm` and re-run this.
  const teavmDist = teavmStageDir();
  for (const { name, contentType } of TEAVM_FILES) {
    const file = join(teavmDist, name);
    if (!existsSync(file)) {
      console.warn(
        `• teavm/${name}: not found at ${file} — run \`just stage-teavm\` (or \`just build-teavm-wasm\`) first`,
      );
      continue;
    }
    const key = teavmKey(name);
    console.log(`  put ${key}`);
    await putLocal(R2_BUCKET, key, file, contentType);
    const info = await stat(file);
    console.log(`  ok (${(info.size / 1024 / 1024).toFixed(1)} MiB staged)`);
  }

  // Ristretto wasm cores live at `runtime/<pin>/<core>.wasm`. Only the
  // public route-exposed cores need to be in miniflare — the JS shim
  // + manifest files are imported at Vite build time from the package
  // dist/ (not fetched through /api/bundles/...), so they don't live in
  // local R2 at all. Same "skip with a hint" pattern as teavm above.
  const runtimeDist = runtimeDistDir();
  for (const name of RUNTIME_WASM_CORES) {
    const file = join(runtimeDist, name);
    if (!existsSync(file)) {
      console.warn(
        `• runtime/${name}: not found at ${file} — run \`just stage-ristretto\` (or \`just publish-ristretto\`) first`,
      );
      continue;
    }
    const key = runtimeKey(name);
    console.log(`  put ${key}`);
    await putLocal(R2_BUCKET, key, file, runtimeContentType(name));
    const info = await stat(file);
    console.log(`  ok (${(info.size / 1024 / 1024).toFixed(1)} MiB staged)`);
  }
}
