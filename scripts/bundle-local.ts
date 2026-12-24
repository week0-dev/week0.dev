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

import { logger } from "@week0/logging";
// Import from relative path - scripts/ isn't a workspace package, so
// pnpm's `@week0/kv` symlink is only visible from workspace members.
import { BUNDLE_KINDS, type BundleKind } from "../packages/kv/src/keys";
import { shortShaOfFiles } from "../packages/bundling/src/sha";

const log = logger.child({ scope: "bundle-local" });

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

function modelsGeneratedDir(): string {
  return join(repoRoot(), "packages", "models", "generated");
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

// Everything the browser fetches for ristretto: the jco glue + its cores.
const RUNTIME_FILES: readonly string[] = [
  "runtime.js",
  "runtime.core.wasm",
  "runtime.core2.wasm",
  "runtime.core3.wasm",
  "runtime.conditional-host-import-0.wasm",
];

function logSection(msg: string): void {
  log.info(`━━ ${msg}`);
}

function shortSha(buf: Buffer | Uint8Array): string {
  return createHash("sha256").update(buf).digest("hex").slice(0, SHA_LEN);
}

function hashDirectorySha256(dir: string): string {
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

  for (const relativePath of files) {
    hasher.update(relativePath);
    hasher.update(Buffer.from([0]));
    hasher.update(readFileSync(join(dir, relativePath)));
  }

  return hasher.digest("hex").slice(0, SHA_LEN);
}

async function fetchPreviewManifest(): Promise<
  Record<BundleKind, string> | undefined
> {
  const url = `${PREVIEW_ORIGIN}/api/bundles/manifest`;
  try {
    log.info({ url }, "GET");
    const res = await fetch(url);
    if (!res.ok) {
      log.warn({ status: res.status }, "preview manifest fetch failed");
      return undefined;
    }
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("application/json")) {
      log.warn(
        { contentType: ct },
        "preview manifest returned non-JSON; preview may not have the content-addressed endpoint yet",
      );
      return undefined;
    }
    return (await res.json()) as Record<BundleKind, string>;
  } catch (err) {
    log.warn({ err }, "preview manifest fetch error");
    return undefined;
  }
}

function ensureDir(p: string): void {
  mkdirSync(p, { recursive: true });
}

async function httpPullBinary(url: string, dest: string): Promise<void> {
  log.info({ url }, "GET");
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) {
    throw new Error(`fetch ${url} failed: ${res.status} ${res.statusText}`);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  ensureDir(dirname(dest));
  await writeFile(dest, bytes);
  log.info(
    { mib: Number((bytes.byteLength / 1024 / 1024).toFixed(1)), dest },
    "cached",
  );
}

async function sourceTeavm(previewSha: string | undefined): Promise<string> {
  const stage = teavmStageDir();
  if (TEAVM_FILES.every((name) => existsSync(join(stage, name)))) {
    const sha = shortShaOfFiles(stage, TEAVM_FILES);
    log.info({ sha }, "teavm: using local build");
    return sha;
  }
  if (!previewSha) {
    throw new Error(
      `teavm: no local build in ${stage} and preview manifest unavailable. ` +
        `Run \`pnpm tsx packages/bundling/bin/cli.ts build-teavm\` first, or wait for preview to deploy the new routes.`,
    );
  }
  log.info({ previewSha }, "teavm: no local build - fetching preview sha");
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
  if (RUNTIME_FILES.every((name) => existsSync(join(stage, name)))) {
    const sha = hashDirectorySha256(stage);
    log.info({ sha }, "ristretto: using local build");
    return sha;
  }
  if (!previewSha) {
    throw new Error(
      `ristretto: no local build in ${stage} and preview manifest unavailable. ` +
        `Run \`pnpm tsx packages/bundling/bin/cli.ts build-ristretto\` first.`,
    );
  }
  log.info({ previewSha }, "ristretto: no local build - fetching preview sha");
  ensureDir(stage);
  for (const name of RUNTIME_FILES) {
    await httpPullBinary(
      `${PREVIEW_ORIGIN}/api/bundles/ristretto/${previewSha}/${name}`,
      join(stage, name),
    );
  }
  return previewSha;
}

async function sourceModels(previewSha: string | undefined): Promise<string> {
  // Models are per-file under models/<sha>/<name>.glb, keyed by the
  // whole generated-directory hash. Local build output is the
  // preference; preview HTTP fallback only picks up .glb filenames we
  // can derive from the preview manifest's listing endpoint - which we
  // don't have, so fallback is limited to the known "Shared.glb"
  // seed. The pre-seeded `Shared.glb` under packages/models/generated/
  // is checked into the repo (via `.gitignore` carve-out - the author
  // keeps a working copy alongside the FreeCAD sources), so first-time
  // contributors who don't have FreeCAD installed can still boot.
  const dir = modelsGeneratedDir();
  const glbs = existsSync(dir)
    ? readdirSync(dir).filter((n) => n.endsWith(".glb"))
    : [];
  if (glbs.length > 0) {
    const sha = hashDirectorySha256(dir);
    log.info({ sha, files: glbs.length }, "models: using local build");
    return sha;
  }
  if (!previewSha) {
    throw new Error(
      `models: no local build in ${dir} and preview manifest unavailable. ` +
        `Run \`pnpm --filter @week0/models build\` (requires FreeCAD 1.0+ with freecadcmd on $PATH), ` +
        `or stage the pre-seeded Shared.glb from the repo.`,
    );
  }
  log.info({ previewSha }, "models: no local build - fetching preview sha");
  ensureDir(dir);
  // Fallback: fetch the canonical Shared.glb. If preview has more
  // models, they won't be mirrored here - it's a seeding shortcut,
  // not a mirror.
  await httpPullBinary(
    `${PREVIEW_ORIGIN}/api/bundles/models/${previewSha}/Shared.glb`,
    join(dir, "Shared.glb"),
  );
  return previewSha;
}

async function sourceRuntimeBundle(
  kind: Exclude<BundleKind, "teavm" | "ristretto" | "models">,
  previewSha: string | undefined,
): Promise<string> {
  const localBundle = join(bundlingBuildDir(kind), "bundle.tar.gz");
  const cacheDir = webCacheDir();
  ensureDir(cacheDir);

  // Preference order:
  //   1. Local build at packages/bundling/dist/<kind>/current/bundle.tar.gz
  //      - freshest, authoritative.
  //   2. Preview-channel sha, already cached (<kind>-<previewSha>.tar.gz).
  //   3. Any existing <kind>-*.tar.gz in the cache dir (covers legacy
  //      pin-named tarballs from before the sha migration - we compute
  //      the content hash and reuse).
  //   4. HTTP pull from preview.

  if (existsSync(localBundle)) {
    const bytes = readFileSync(localBundle);
    const sha = shortSha(bytes);
    const dest = join(cacheDir, `${kind}-${sha}.tar.gz`);
    if (!existsSync(dest)) {
      copyFileSync(localBundle, dest);
      log.info(
        {
          kind,
          dest,
          mib: Number((bytes.length / 1024 / 1024).toFixed(1)),
          sha,
        },
        `${kind}: copied local build`,
      );
    } else {
      log.info({ kind, dest, sha }, `${kind}: already cached`);
    }
    return sha;
  }

  if (previewSha) {
    const cached = join(cacheDir, `${kind}-${previewSha}.tar.gz`);
    if (existsSync(cached)) {
      const info = statSync(cached);
      log.info(
        {
          kind,
          cached,
          mib: Number((info.size / 1024 / 1024).toFixed(1)),
          sha: previewSha,
        },
        `${kind}: using cached`,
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
    log.info(
      { kind, entry: legacy[0], sha },
      `${kind}: hashed legacy cache entry`,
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
  logSection("Fetching preview-channel manifest (soft dependency)");
  const previewManifest = await fetchPreviewManifest();
  if (previewManifest) {
    log.info({ manifest: previewManifest }, "preview manifest");
  } else {
    log.info("preview unavailable - relying on local builds only");
  }

  logSection("Sourcing bundles (local build first, preview HTTP fallback)");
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
    } else if (kind === "models") {
      seedManifest.models = await sourceModels(previewSha);
    } else {
      seedManifest[kind] = await sourceRuntimeBundle(kind, previewSha);
    }
  }

  logSection("Writing staged-manifest.json (for Node tests)");
  const manifestPath = join(webCacheDir(), "staged-manifest.json");
  ensureDir(webCacheDir());
  writeFileSync(manifestPath, JSON.stringify(seedManifest, null, 2) + "\n");
  log.info({ path: manifestPath }, "wrote manifest");

  logSection("Seeding miniflare R2 + KV via wrangler");
  await runCli(["seed-local", "--manifest", manifestPath]);

  logSection("✓ bundle-local complete");
  log.info("Open a Java lesson at http://localhost:5173 after `just dev`.");
  log.info({ shas: seedManifest }, "final shas");
}

main().catch((err) => {
  log.error({ err }, "bundle-local failed");
  process.exit(1);
});
