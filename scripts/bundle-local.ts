#!/usr/bin/env -S pnpm tsx
// Full local-env bootstrap for `just dev`. After this runs:
//   - packages/webassembly/teavm-compiler/dist/ has the four teavm files
//   - packages/webassembly/runtime/dist/ has the ristretto cores + JS shim
//   - web/.cache/bundles/<kind>-<sha>.tar.gz exists for jdk/wpilib/practice-field
//   - miniflare R2 (web/.wrangler/state/v3/r2) has every file under its
//     content-addressed key
//   - miniflare KV (web/.wrangler/state/v3/kv) has
//     `bundles:channels:preview:<kind>` = <sha> for every kind
//   - web/.cache/bundles/staged-manifest.json has the sha map (Node tests
//     read from here instead of the deleted `*_PIN` constants).
//
// Sources, in order of preference:
//   - teavm + ristretto: on-disk builds if present
//     (packages/webassembly/*/dist/), else HTTP pull from preview.week0.dev.
//   - jdk / wpilib / practice-field: local tarballs from
//     packages/bundling/dist/<kind>/current/bundle.tar.gz if present, else
//     cached HTTP pull from preview.week0.dev.
//
// Zero Cloudflare API calls. Public HTTP + miniflare wrangler only.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Import from relative path — scripts/ isn't a workspace package, so
// pnpm's `@week0/kv` symlink is only visible from workspace members.
import { BUNDLE_KINDS, type BundleKind } from "../packages/kv/src/keys";

const PREVIEW_ORIGIN =
  process.env.PREVIEW_ORIGIN ?? "https://preview.week0.dev";
const SHA_LEN = 12;

function repoRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "..");
}

function webCacheDir(): string {
  return join(repoRoot(), "web", ".cache", "bundles");
}

function teavmStageDir(): string {
  return join(repoRoot(), "packages", "webassembly", "teavm-compiler", "dist");
}

function runtimeStageDir(): string {
  return join(repoRoot(), "packages", "webassembly", "runtime", "dist");
}

function bundlingBuildDir(kind: BundleKind): string {
  return join(repoRoot(), "packages", "bundling", "dist", kind, "current");
}

const TEAVM_FILES: readonly string[] = [
  "compiler.wasm.gz",
  "compiler.wasm-runtime.js",
  "compile-classlib-teavm.bin.gz",
  "runtime-classlib-teavm.bin.gz",
];

const RUNTIME_WASM_CORES: readonly string[] = [
  "runtime.core.wasm",
  "runtime.core2.wasm",
  "runtime.core3.wasm",
  "runtime.conditional-host-import-0.wasm",
];

function section(msg: string): void {
  console.log(`\n\x1b[36m━━ ${msg}\x1b[0m`);
}

function shortSha(buf: Buffer | Uint8Array): string {
  return createHash("sha256").update(buf).digest("hex").slice(0, SHA_LEN);
}

function shaOfDir(dir: string): string {
  const hasher = createHash("sha256");
  const files: string[] = [];
  const walk = (sub: string): void => {
    const full = sub ? join(dir, sub) : dir;
    for (const ent of readdirSync(full, { withFileTypes: true })) {
      const rel = sub ? `${sub}/${ent.name}` : ent.name;
      if (ent.isDirectory()) walk(rel);
      else if (ent.isFile()) files.push(rel);
    }
  };
  walk("");
  files.sort();
  for (const rel of files) {
    hasher.update(rel);
    hasher.update(Buffer.from([0]));
    hasher.update(readFileSync(join(dir, rel)));
  }
  return hasher.digest("hex").slice(0, SHA_LEN);
}

async function fetchPreviewManifest(): Promise<
  Record<BundleKind, string> | undefined
> {
  const url = `${PREVIEW_ORIGIN}/api/bundles/manifest`;
  try {
    console.log(`  GET ${url}`);
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`  preview manifest fetch failed: ${res.status}`);
      return undefined;
    }
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("application/json")) {
      console.warn(
        `  preview manifest returned non-JSON (${ct}). preview may not have the content-addressed endpoint yet.`,
      );
      return undefined;
    }
    return (await res.json()) as Record<BundleKind, string>;
  } catch (err) {
    console.warn(`  preview manifest fetch error: ${(err as Error).message}`);
    return undefined;
  }
}

function ensureDir(p: string): void {
  mkdirSync(p, { recursive: true });
}

async function httpPullBinary(url: string, dest: string): Promise<void> {
  console.log(`  GET ${url}`);
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) {
    throw new Error(`fetch ${url} failed: ${res.status} ${res.statusText}`);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  ensureDir(dirname(dest));
  await writeFile(dest, bytes);
  console.log(
    `  cached ${(bytes.byteLength / 1024 / 1024).toFixed(1)} MiB → ${dest}`,
  );
}

async function sourceTeavm(previewSha: string | undefined): Promise<string> {
  const stage = teavmStageDir();
  const primary = join(stage, "compiler.wasm.gz");
  if (existsSync(primary)) {
    const sha = shortSha(readFileSync(primary));
    console.log(`  teavm: using local build (sha ${sha})`);
    return sha;
  }
  if (!previewSha) {
    throw new Error(
      `teavm: no local build in ${stage} and preview manifest unavailable. ` +
        `Run \`pnpm tsx packages/bundling/bin/cli.ts build-teavm\` first, or wait for preview to deploy the new routes.`,
    );
  }
  console.log(`  teavm: no local build — fetching preview sha ${previewSha}`);
  ensureDir(stage);
  for (const name of TEAVM_FILES) {
    await httpPullBinary(
      `${PREVIEW_ORIGIN}/api/bundles/teavm/${previewSha}/${name}`,
      join(stage, name),
    );
  }
  return previewSha;
}

async function sourceRistretto(
  previewSha: string | undefined,
): Promise<string> {
  const stage = runtimeStageDir();
  const canary = join(stage, "runtime.core.wasm");
  if (existsSync(canary)) {
    const sha = shaOfDir(stage);
    console.log(`  ristretto: using local build (sha ${sha})`);
    return sha;
  }
  if (!previewSha) {
    throw new Error(
      `ristretto: no local build in ${stage} and preview manifest unavailable. ` +
        `Run \`pnpm tsx packages/bundling/bin/cli.ts build-ristretto\` first.`,
    );
  }
  console.log(
    `  ristretto: no local build — fetching preview sha ${previewSha}`,
  );
  ensureDir(stage);
  for (const name of RUNTIME_WASM_CORES) {
    await httpPullBinary(
      `${PREVIEW_ORIGIN}/api/bundles/ristretto/${previewSha}/${name}`,
      join(stage, name),
    );
  }
  return previewSha;
}

async function sourceRuntimeBundle(
  kind: Exclude<BundleKind, "teavm" | "ristretto">,
  previewSha: string | undefined,
): Promise<string> {
  const localBundle = join(bundlingBuildDir(kind), "bundle.tar.gz");
  const cacheDir = webCacheDir();
  ensureDir(cacheDir);

  // Preference order:
  //   1. Local build at packages/bundling/dist/<kind>/current/bundle.tar.gz
  //      — freshest, authoritative.
  //   2. Preview-channel sha, already cached (<kind>-<previewSha>.tar.gz).
  //   3. Any existing <kind>-*.tar.gz in the cache dir (covers legacy
  //      pin-named tarballs from before the sha migration — we compute
  //      the content hash and reuse).
  //   4. HTTP pull from preview.

  if (existsSync(localBundle)) {
    const bytes = readFileSync(localBundle);
    const sha = shortSha(bytes);
    const dest = join(cacheDir, `${kind}-${sha}.tar.gz`);
    if (!existsSync(dest)) {
      copyFileSync(localBundle, dest);
      console.log(
        `  ${kind}: copied local build → ${dest} (${(bytes.length / 1024 / 1024).toFixed(1)} MiB, sha ${sha})`,
      );
    } else {
      console.log(`  ${kind}: already cached at ${dest} (sha ${sha})`);
    }
    return sha;
  }

  if (previewSha) {
    const cached = join(cacheDir, `${kind}-${previewSha}.tar.gz`);
    if (existsSync(cached)) {
      const info = statSync(cached);
      console.log(
        `  ${kind}: using cached ${cached} (${(info.size / 1024 / 1024).toFixed(1)} MiB, sha ${previewSha})`,
      );
      return previewSha;
    }
  }

  // Fallback: any pre-existing cache entry for this kind. Covers the
  // migration case where the cache was populated with legacy
  // pin-named tarballs; we rehash + rename.
  const legacy = readdirSync(cacheDir, { withFileTypes: true })
    .filter(
      (d) =>
        d.isFile() &&
        d.name.startsWith(`${kind}-`) &&
        d.name.endsWith(".tar.gz"),
    )
    .map((d) => d.name);
  if (legacy.length > 0) {
    const src = join(cacheDir, legacy[0]!);
    const bytes = readFileSync(src);
    const sha = shortSha(bytes);
    const dest = join(cacheDir, `${kind}-${sha}.tar.gz`);
    if (dest !== src && !existsSync(dest)) {
      copyFileSync(src, dest);
    }
    console.log(
      `  ${kind}: hashed legacy cache entry ${legacy[0]} → sha ${sha}`,
    );
    return sha;
  }

  if (!previewSha) {
    throw new Error(
      `${kind}: no local build at ${localBundle}, no cache entry, and preview manifest unavailable. ` +
        `Run \`pnpm tsx packages/bundling/bin/cli.ts build-${kind}\` first.`,
    );
  }
  const dest = join(cacheDir, `${kind}-${previewSha}.tar.gz`);
  await httpPullBinary(
    `${PREVIEW_ORIGIN}/api/bundles/${kind}/${previewSha}/bundle.tar.gz`,
    dest,
  );
  return previewSha;
}

function runCli(args: readonly string[]): Promise<void> {
  return new Promise((res, rej) => {
    const child = spawn(
      "pnpm",
      ["tsx", "packages/bundling/bin/cli.ts", ...args],
      {
        cwd: repoRoot(),
        stdio: "inherit",
        env: { ...process.env, SKIP_KV_WRITETHROUGH: "1" },
      },
    );
    child.on("exit", (code) => {
      if (code === 0) res();
      else rej(new Error(`cli ${args.join(" ")} exited ${code}`));
    });
    child.on("error", rej);
  });
}

async function main(): Promise<void> {
  section("Fetching preview-channel manifest (soft dependency)");
  const previewManifest = await fetchPreviewManifest();
  if (previewManifest) {
    console.log(
      `  preview: ${Object.entries(previewManifest)
        .map(([k, v]) => `${k}=${v}`)
        .join(" ")}`,
    );
  } else {
    console.log(`  (preview unavailable — relying on local builds only)`);
  }

  section("Sourcing bundles (local build first, preview HTTP fallback)");
  const seedManifest: Record<BundleKind, string> = {} as Record<
    BundleKind,
    string
  >;
  for (const kind of BUNDLE_KINDS) {
    const previewSha = previewManifest?.[kind];
    if (kind === "teavm") {
      seedManifest.teavm = await sourceTeavm(previewSha);
    } else if (kind === "ristretto") {
      seedManifest.ristretto = await sourceRistretto(previewSha);
    } else {
      seedManifest[kind] = await sourceRuntimeBundle(kind, previewSha);
    }
  }

  section("Writing staged-manifest.json (for Node tests)");
  const manifestPath = join(webCacheDir(), "staged-manifest.json");
  ensureDir(webCacheDir());
  writeFileSync(manifestPath, JSON.stringify(seedManifest, null, 2) + "\n");
  console.log(`  → ${manifestPath}`);

  section("Seeding miniflare R2 + KV via wrangler");
  await runCli(["seed-local", "--manifest", manifestPath]);

  section("✓ bundle-local complete");
  console.log(
    "  Open a Java lesson at http://localhost:5173 after \`just dev\`.",
  );
  console.log(
    `  shas: ${Object.entries(seedManifest)
      .map(([k, v]) => `${k}=${v}`)
      .join(" ")}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
