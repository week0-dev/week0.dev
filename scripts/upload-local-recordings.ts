#!/usr/bin/env -S tsx
/**
 * Replicate every locally-saved recording asset from miniflare's R2
 * emulator up to real Cloudflare R2.
 *
 * Why this exists: `web/src/server/recordings.ts` reads events.jsonl +
 * metadata.json through the `env.R2` binding (= local miniflare in
 * dev) but returns a presigned remote-R2 URL for audio.webm. If you
 * recorded a lesson while running `just dev`, all three assets live
 * only in local miniflare - events + metadata load fine, audio 404s
 * on `r2.cloudflarestorage.com`. This script walks the miniflare
 * sqlite index, finds every object under `recordings/`, and PUTs each
 * one to real R2 so the audio URL resolves.
 *
 * Uses the same auth path as `packages/bundling` - `aws4fetch` +
 * `web/.dev.vars` R2 creds. No `wrangler login` required.
 *
 * Idempotency: unconditional PUT. Re-running overwrites remote objects
 * with the current local copies.
 *
 * Usage:
 *   pnpm tsx scripts/upload-local-recordings.ts
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { logger } from "@week0/logging";
import {
  awsFromEnvOrDevVars,
  objectUrl,
  repoRoot,
} from "../packages/bundling/src/r2.ts";
import { R2_BUCKET } from "../packages/bundling/src/key.ts";

const PREFIX = "recordings/";

const log = logger.child({ scope: "upload-recordings" });

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / 1024 / 1024).toFixed(2)} MiB`;
}

type ObjectRow = {
  key: string;
  blobId: string;
  size: number;
  contentType: string;
};

/** Parse http_metadata JSON column → MIME type (fallback octet-stream). */
function contentTypeFromMetadata(json: string): string {
  try {
    const parsed = JSON.parse(json) as { contentType?: string };
    return parsed.contentType ?? "application/octet-stream";
  } catch {
    return "application/octet-stream";
  }
}

/** Enumerate every `recordings/*` row via sqlite3 CLI. Uses a
 *  quadrupled pipe `||||` as the column separator so inner JSON pipes
 *  can't fake a column break. */
function listLocalObjects(indexPath: string): ObjectRow[] {
  const SEP = "||||";
  const query = `SELECT key, blob_id, size, http_metadata
                 FROM _mf_objects
                 WHERE key LIKE '${PREFIX}%'
                 ORDER BY key;`;
  const res = spawnSync("sqlite3", ["-separator", SEP, indexPath, query], {
    encoding: "utf8",
  });
  if (res.status !== 0) {
    throw new Error(
      `sqlite3 failed (${res.status}): ${res.stderr || res.stdout}`,
    );
  }
  const out: ObjectRow[] = [];
  for (const line of res.stdout.split("\n")) {
    if (!line.trim()) continue;
    const parts = line.split(SEP);
    if (parts.length < 4) {
      log.warn({ line }, "skipping malformed row");
      continue;
    }
    const [key, blobId, sizeStr, metaJson] = parts as [
      string,
      string,
      string,
      string,
    ];
    out.push({
      key,
      blobId,
      size: Number.parseInt(sizeStr, 10),
      contentType: contentTypeFromMetadata(metaJson),
    });
  }
  return out;
}

/** Group a row list by recording id (key is `recordings/<id>/<asset>`). */
function groupByRecording(rows: ObjectRow[]): Map<string, ObjectRow[]> {
  const out = new Map<string, ObjectRow[]>();
  for (const row of rows) {
    const rest = row.key.slice(PREFIX.length);
    const id = rest.split("/")[0] ?? "<unknown>";
    const bucket = out.get(id);
    if (bucket) bucket.push(row);
    else out.set(id, [row]);
  }
  return out;
}

async function main(): Promise<void> {
  // --- Preflight ----------------------------------------------------
  log.info("━━ Preflight");

  const sqliteCheck = spawnSync("sqlite3", ["--version"], { encoding: "utf8" });
  if (sqliteCheck.status !== 0) {
    log.error("sqlite3 not in PATH - install it and rerun.");
    process.exit(1);
  }
  log.info({ version: sqliteCheck.stdout.split(" ")[0]?.trim() }, "sqlite3");

  const webDir = join(repoRoot(), "web");
  const stateDir = join(webDir, ".wrangler", "state", "v3", "r2");
  const indexDir = join(stateDir, "miniflare-R2BucketObject");
  const blobsDir = join(stateDir, R2_BUCKET, "blobs");

  if (!existsSync(stateDir)) {
    log.error({ stateDir }, "no local R2 state");
    log.info("run `just dev` and record a session first.");
    process.exit(1);
  }
  log.info({ stateDir }, "state dir");

  // Miniflare names the bucket index after a hash of the bucket name.
  // Find the only matching .sqlite that isn't `metadata.sqlite`.
  const sqliteFiles = spawnSync(
    "find",
    [
      indexDir,
      "-maxdepth",
      "1",
      "-name",
      "*.sqlite",
      "!",
      "-name",
      "metadata.sqlite",
    ],
    { encoding: "utf8" },
  );
  const indexPath = sqliteFiles.stdout
    .split("\n")
    .map((s) => s.trim())
    .find((s) => s.length > 0);
  if (!indexPath || !existsSync(indexPath)) {
    log.error({ indexDir }, "no R2 index sqlite found");
    process.exit(1);
  }
  log.info({ indexPath }, "R2 index");

  if (!existsSync(blobsDir)) {
    log.error({ blobsDir }, "no blob dir");
    process.exit(1);
  }
  log.info({ blobsDir }, "blobs dir");

  // awsFromEnvOrDevVars throws if creds are missing, which surfaces
  // here with a clear message rather than a confusing HTTP 401 later.
  log.info("loading R2 credentials from env / web/.dev.vars");
  const aws = awsFromEnvOrDevVars();
  log.info({ bucket: R2_BUCKET }, "bucket");

  // --- Enumerate ----------------------------------------------------
  log.info(`━━ Enumerating local objects under ${R2_BUCKET}/${PREFIX}`);
  const rows = listLocalObjects(indexPath);
  if (rows.length === 0) {
    log.warn(
      { prefix: PREFIX },
      "no local objects matched prefix - nothing to upload",
    );
    return;
  }
  log.info({ count: rows.length }, "found objects");

  const groups = groupByRecording(rows);
  const sortedIds = [...groups.keys()].sort();

  for (const id of sortedIds) {
    const assets = groups.get(id)!;
    const total = assets.reduce((n, r) => n + r.size, 0);
    log.info(
      { id, assets: assets.length, bytes: fmtBytes(total) },
      "recording",
    );
  }

  // --- Upload loop --------------------------------------------------
  log.info("━━ Uploading to remote R2");
  const started = Date.now();
  let okCount = 0;
  let failCount = 0;
  let totalBytes = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    log.info(
      {
        i: i + 1,
        n: rows.length,
        key: row.key,
        blobId: row.blobId,
        size: row.size,
        contentType: row.contentType,
      },
      `[${i + 1}/${rows.length}] ${row.key}`,
    );

    const blobPath = join(blobsDir, row.blobId);

    if (!existsSync(blobPath)) {
      log.error({ blobPath }, "missing blob on disk - skipping");
      failCount++;
      continue;
    }

    // Size sanity - warn but still upload; a mismatch means the sqlite
    // index got out of sync with the blobs directory but the blob is
    // probably still the right bytes.
    const stat = statSync(blobPath);
    if (stat.size !== row.size) {
      log.warn(
        { expected: row.size, actual: stat.size },
        "size mismatch - uploading file size",
      );
    }

    // Raw bytes - the recorder now stamps the WebM Duration header at
    // stop() time (see web/src/routes/dev/record.tsx::startAudioRig),
    // so audio.webm blobs arrive at R2 already seekable. No post-hoc
    // fix-webm-duration pass here.
    const bytes: Uint8Array = new Uint8Array(readFileSync(blobPath));

    const url = objectUrl({ bucket: R2_BUCKET, key: row.key });
    const stepStart = Date.now();
    try {
      const resp = await aws.fetch(url, {
        method: "PUT",
        body: bytes as BodyInit,
        headers: { "content-type": row.contentType },
      });
      if (!resp.ok) {
        const body = await resp.text();
        log.error(
          { status: resp.status, body: body.slice(0, 200) },
          "PUT failed",
        );
        failCount++;
        continue;
      }
      const dur = Number(((Date.now() - stepStart) / 1000).toFixed(2));
      log.info({ seconds: dur, status: resp.status }, "uploaded");
      okCount++;
      totalBytes += bytes.byteLength;
    } catch (err) {
      log.error({ err }, "upload threw");
      failCount++;
    }
  }

  // --- Summary ------------------------------------------------------
  const elapsed = Number(((Date.now() - started) / 1000).toFixed(1));
  log.info(
    {
      uploaded: okCount,
      failed: failCount,
      bytes: totalBytes,
      bytesHuman: fmtBytes(totalBytes),
      elapsedSeconds: elapsed,
    },
    "━━ Summary",
  );

  if (failCount > 0) {
    log.error("some uploads failed - see per-object logs above");
    process.exit(1);
  }

  log.info("✓ done - remote R2 now has every local recording asset");
}

main().catch((err) => {
  log.error({ err }, "fatal");
  process.exit(1);
});
