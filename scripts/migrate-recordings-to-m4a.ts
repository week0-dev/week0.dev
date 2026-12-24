#!/usr/bin/env -S tsx
/**
 * One-off: give every recording in remote R2 an `audio.m4a`.
 *
 * Recordings made before AAC became the only format have `audio.webm` (or
 * .ogg/.mp4), which the app no longer looks for. This transcodes each one
 * with ffmpeg and uploads the result next to the original. Recording ids
 * stay the same, and the originals are never modified or deleted.
 *
 * Usage:
 *   pnpm tsx scripts/migrate-recordings-to-m4a.ts           # list only
 *   pnpm tsx scripts/migrate-recordings-to-m4a.ts --write   # upload
 */

import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { logger } from "@week0/logging";
import {
  awsFromEnvOrDevVars,
  fetchObject,
  listObjects,
  putIfMissing,
} from "../packages/bundling/src/r2.ts";

const log = logger.child({ scope: "migrate-recordings" });
const run = promisify(execFile);
const write = process.argv.includes("--write");

const aws = awsFromEnvOrDevVars();
const keys = (await listObjects({ aws, prefix: "recordings/" })).map(
  (o) => o.key,
);
const existing = new Set(keys);
const pending = keys.flatMap((from) => {
  const to = from.replace(/\/audio\.(webm|ogg|mp4)$/, "/audio.m4a");
  return to === from || existing.has(to) ? [] : [{ from, to }];
});
log.info({ pending: pending.length, write }, "recordings without audio.m4a");

/** Decode the whole file and return its audio length in seconds. */
async function decodedSeconds(file: string): Promise<number> {
  const { stdout } = await run("ffmpeg", [
    ...["-v", "error", "-i", file, "-map", "0:a", "-f", "null"],
    ...["-progress", "pipe:1", "-"],
  ]);
  const times = [...stdout.matchAll(/^out_time_us=(\d+)$/gm)];
  return Number(times.at(-1)?.[1]) / 1e6;
}

async function convert(from: string, to: string): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "week0-recording-"));
  try {
    const input = join(dir, "input");
    const output = join(dir, "audio.m4a");
    writeFileSync(input, await fetchObject({ aws, key: from }));
    await run("ffmpeg", [
      ...["-v", "error", "-i", input, "-vn"],
      ...["-c:a", "aac", "-ac", "1", "-b:a", "96k"],
      ...["-movflags", "+faststart", output],
    ]);
    const [before, after] = await Promise.all([
      decodedSeconds(input),
      decodedSeconds(output),
    ]);
    // Negated so NaN fails too.
    if (!(Math.abs(before - after) < 0.1)) {
      throw new Error(`${from}: length changed from ${before}s to ${after}s`);
    }
    const bytes = readFileSync(output);
    await putIfMissing({ aws, key: to, bytes, contentType: "audio/mp4" });
    log.info({ to, bytes: bytes.byteLength, seconds: after }, "uploaded");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (write) {
  const results = await Promise.allSettled(
    pending.map(({ from, to }) => convert(from, to)),
  );
  for (const r of results) {
    if (r.status === "rejected") {
      log.error({ err: r.reason }, "conversion failed");
      process.exitCode = 1;
    }
  }
} else {
  for (const p of pending) log.info(p, "would convert");
}
