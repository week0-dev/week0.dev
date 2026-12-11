#!/usr/bin/env -S tsx
/**
 * Replicate every locally-saved recording asset from miniflare's R2
 * emulator up to real Cloudflare R2.
 *
 * Why this exists: `web/src/server/recordings.ts` reads events.jsonl +
 * metadata.json through the `env.R2` binding (= local miniflare in
 * dev) but returns a presigned remote-R2 URL for audio.webm. If you
 * recorded a lesson while running `just dev`, all three assets live
 * only in local miniflare — events + metadata load fine, audio 404s
 * on `r2.cloudflarestorage.com`. This script walks the miniflare
 * sqlite index, finds every object under `recordings/`, and PUTs each
 * one to real R2 so the audio URL resolves.
 *
 * Uses the same auth path as `packages/bundling` — `aws4fetch` +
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
import fixWebmDuration from "fix-webm-duration";
import {
  awsFromEnvOrDevVars,
  objectUrl,
  repoRoot,
} from "../packages/bundling/src/r2.ts";
import { R2_BUCKET } from "../packages/bundling/src/key.ts";

const PREFIX = "recordings/";

// --- Logging helpers ------------------------------------------------
// ANSI escapes work whether stdout is a TTY or redirected — downstream
// consumers can strip with `sed 's/\x1b\[[0-9;]*m//g'`.
const C = {
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  bold: "\x1b[1m",
  reset: "\x1b[0m",
};

const log = {
  hdr: (s: string) => console.log(`\n${C.bold}${C.cyan}━━ ${s}${C.reset}`),
  step: (s: string) => console.log(`${C.cyan}▸${C.reset} ${s}`),
  info: (s: string) => console.log(`${C.gray}  · ${s}${C.reset}`),
  ok: (s: string) => console.log(`${C.green}  ✓ ${s}${C.reset}`),
  warn: (s: string) => console.log(`${C.yellow}  ! ${s}${C.reset}`),
  err: (s: string) => console.error(`${C.red}  ✗ ${s}${C.reset}`),
};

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
      log.warn(`skipping malformed row: ${line}`);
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

/** Parse events.jsonl line-by-line and return the `t` of the last line.
 *  That's the recording's duration — the dispatcher stamps `t` in ms
 *  and the final event's `t` matches the recorder's wall clock. Falls
 *  back to `null` if the file is unreadable or empty. */
function durationFromEvents(path: string): number | null {
  if (!existsSync(path)) return null;
  const text = readFileSync(path, "utf8");
  // Walk backward to the last non-empty line — events.jsonl is NDJSON.
  const lines = text.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!.trim();
    if (!line) continue;
    try {
      const parsed = JSON.parse(line) as { t?: number };
      if (typeof parsed.t === "number") return parsed.t;
    } catch {
      // Malformed trailing line is possible if the recorder crashed mid-
      // write; keep walking.
      continue;
    }
  }
  return null;
}

/**
 * Repair a MediaRecorder WebM so its `SegmentInfo` carries a real
 * `Duration`. MediaRecorder streams the file and never writes one, so
 * browsers end up with `audio.duration === Infinity` and refuse to
 * seek. `fix-webm-duration` injects the duration (in ms) into the
 * header. Returns the fixed bytes copied into a fresh ArrayBuffer so
 * TS's strict Uint8Array<ArrayBuffer> type (which excludes
 * SharedArrayBuffer-backed views) is satisfied downstream.
 */
async function fixWebmBlob(
  bytes: Uint8Array,
  durationMs: number,
): Promise<Uint8Array> {
  const blob = new Blob([bytes as BlobPart], { type: "audio/webm" });
  const fixed = await fixWebmDuration(blob, durationMs, { logger: false });
  const buf = await fixed.arrayBuffer();
  const out = new Uint8Array(buf.byteLength);
  out.set(new Uint8Array(buf));
  return out;
}

async function main(): Promise<void> {
  // --- Preflight ----------------------------------------------------
  log.hdr("Preflight");

  const sqliteCheck = spawnSync("sqlite3", ["--version"], { encoding: "utf8" });
  if (sqliteCheck.status !== 0) {
    log.err("sqlite3 not in PATH — install it and rerun.");
    process.exit(1);
  }
  log.info(`sqlite3: ${sqliteCheck.stdout.split(" ")[0]?.trim()}`);

  const webDir = join(repoRoot(), "web");
  const stateDir = join(webDir, ".wrangler", "state", "v3", "r2");
  const indexDir = join(stateDir, "miniflare-R2BucketObject");
  const blobsDir = join(stateDir, R2_BUCKET, "blobs");

  if (!existsSync(stateDir)) {
    log.err(`no local R2 state at ${stateDir}`);
    log.info("run `just dev` and record a session first.");
    process.exit(1);
  }
  log.info(`state dir: ${stateDir}`);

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
    log.err(`no R2 index sqlite found in ${indexDir}`);
    process.exit(1);
  }
  log.info(`R2 index: ${indexPath}`);

  if (!existsSync(blobsDir)) {
    log.err(`no blob dir at ${blobsDir}`);
    process.exit(1);
  }
  log.info(`blobs dir: ${blobsDir}`);

  // awsFromEnvOrDevVars throws if creds are missing, which surfaces
  // here with a clear message rather than a confusing HTTP 401 later.
  log.step("loading R2 credentials from env / web/.dev.vars");
  const aws = awsFromEnvOrDevVars();
  log.info(`bucket: ${R2_BUCKET}`);

  // --- Enumerate ----------------------------------------------------
  log.hdr(`Enumerating local objects under ${R2_BUCKET}/${PREFIX}`);
  const rows = listLocalObjects(indexPath);
  if (rows.length === 0) {
    log.warn(
      `no local objects matched prefix "${PREFIX}" — nothing to upload.`,
    );
    return;
  }
  log.info(`found ${rows.length} object(s)`);

  const groups = groupByRecording(rows);
  const sortedIds = [...groups.keys()].sort();

  // Precompute the event-clock duration per recording so the audio-
  // repair branch below can inject it into the WebM header. If a
  // recording has no events.jsonl locally (shouldn't normally happen —
  // the recorder uploads all three assets at once) we fall through
  // and upload the audio as-is with a warning.
  const durations = new Map<string, number>();
  for (const id of sortedIds) {
    const assets = groups.get(id)!;
    const eventsRow = assets.find((a) => a.key.endsWith("/events.jsonl"));
    if (!eventsRow) continue;
    const eventsPath = join(blobsDir, eventsRow.blobId);
    const d = durationFromEvents(eventsPath);
    if (d != null) durations.set(id, d);
  }

  for (const id of sortedIds) {
    const assets = groups.get(id)!;
    const total = assets.reduce((n, r) => n + r.size, 0);
    const d = durations.get(id);
    log.info(
      `${id}  (${assets.length} asset${assets.length === 1 ? "" : "s"}, ${fmtBytes(total)}${d != null ? `, duration ${(d / 1000).toFixed(1)}s` : ", duration unknown"})`,
    );
  }

  // --- Upload loop --------------------------------------------------
  log.hdr("Uploading to remote R2");
  const started = Date.now();
  let okCount = 0;
  let failCount = 0;
  let totalBytes = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const progress = `[${i + 1}/${rows.length}]`;
    console.log(`\n${C.bold}${progress}${C.reset} ${row.key}`);
    log.info(`blob_id     : ${row.blobId}`);
    log.info(`size        : ${row.size} bytes (${fmtBytes(row.size)})`);
    log.info(`content-type: ${row.contentType}`);

    const blobPath = join(blobsDir, row.blobId);
    log.info(`blob path   : ${blobPath}`);

    if (!existsSync(blobPath)) {
      log.err("missing blob on disk — skipping");
      failCount++;
      continue;
    }

    // Size sanity — warn but still upload; a mismatch means the sqlite
    // index got out of sync with the blobs directory but the blob is
    // probably still the right bytes.
    const stat = statSync(blobPath);
    if (stat.size !== row.size) {
      log.warn(
        `size mismatch (sqlite says ${row.size}, file is ${stat.size}) — uploading file size`,
      );
    }

    // Widen to `Uint8Array` (unparameterized) so both the readFileSync
    // result and the fix-webm-duration output assign cleanly — TS 5+
    // parameterizes Uint8Array by its backing buffer kind and they
    // don't unify otherwise.
    let bytes: Uint8Array = new Uint8Array(readFileSync(blobPath));

    // Repair MediaRecorder's missing Duration before uploading audio.
    // Without this, remote R2 ends up serving the same unseekable webm
    // the user just pulled out of local miniflare — the upload would
    // move bytes but the replay would still snap back to 0.
    if (row.key.endsWith("/audio.webm")) {
      const recordingId = row.key.slice(PREFIX.length).split("/")[0] ?? "";
      const durationMs = durations.get(recordingId);
      if (durationMs == null) {
        log.warn(
          "no events.jsonl duration for this recording — uploading audio unmodified",
        );
      } else {
        try {
          const before = bytes.byteLength;
          bytes = await fixWebmBlob(bytes, durationMs);
          log.info(
            `webm fixed  : stamped Duration=${(durationMs / 1000).toFixed(2)}s (${before} B → ${bytes.byteLength} B)`,
          );
        } catch (err) {
          log.warn(
            `fix-webm-duration threw (${(err as Error).message}) — uploading original bytes`,
          );
        }
      }
    }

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
        log.err(`PUT failed: HTTP ${resp.status} ${body.slice(0, 200)}`);
        failCount++;
        continue;
      }
      const dur = ((Date.now() - stepStart) / 1000).toFixed(2);
      log.ok(`uploaded in ${dur}s (HTTP ${resp.status})`);
      okCount++;
      // Use the possibly-repaired byte length (fixed webm is slightly
      // larger than the original) so the summary is accurate.
      totalBytes += bytes.byteLength;
    } catch (err) {
      log.err(`upload threw: ${(err as Error).message}`);
      failCount++;
    }
  }

  // --- Summary ------------------------------------------------------
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  log.hdr("Summary");
  console.log(`  objects uploaded : ${C.green}${okCount}${C.reset}`);
  console.log(
    `  objects failed   : ${failCount > 0 ? C.red : C.gray}${failCount}${C.reset}`,
  );
  console.log(`  bytes transferred: ${fmtBytes(totalBytes)} (${totalBytes} B)`);
  console.log(`  elapsed          : ${elapsed}s`);

  if (failCount > 0) {
    log.err("some uploads failed — see per-object logs above.");
    process.exit(1);
  }

  console.log(
    `\n${C.green}✓ done${C.reset} — remote R2 now has every local recording asset.`,
  );
}

main().catch((err) => {
  log.err(`fatal: ${(err as Error).stack ?? err}`);
  process.exit(1);
});
