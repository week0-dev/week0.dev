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
import { pkgRoot } from "../paths.ts";
import { R2_BUCKET, RUNTIME_BUNDLES, runtimeBundleKey } from "../catalog.ts";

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
    "application/gzip",
    "--local",
  ]);
}

export async function seedLocal(): Promise<void> {
  if (RUNTIME_BUNDLES.length === 0) {
    console.log("No runtime bundles in catalog; nothing to seed.");
    return;
  }

  console.log(
    `Seeding local R2 bucket ${R2_BUCKET} with ${RUNTIME_BUNDLES.length} bundle(s).`,
  );

  for (const bundle of RUNTIME_BUNDLES) {
    const file = await ensureCached(bundle.kind, bundle.pin);
    const key = runtimeBundleKey(bundle.kind, bundle.pin);
    console.log(`  put ${key}`);
    await putLocal(R2_BUCKET, key, file);
    const info = await stat(file);
    console.log(`  ok (${Math.round(info.size / 1024 / 1024)} MiB staged)`);
  }
}
