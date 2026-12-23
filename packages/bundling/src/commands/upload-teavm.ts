// Push locally-built teavm artifacts (from `build-teavm`) to R2 under
// `teavm/<sha>/<filename>`. `<sha>` is the short sha256 of
// `compiler.wasm.gz` (the biggest + most representative artifact - the
// other three files travel with it). After a successful PUT round, the
// resolved sha is written through to KV
// `bundles:channels:preview:teavm`.
//
// Idempotent via putIfMissing. Four artifacts per sha.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { R2_BUCKET, TEAVM_FILES, teavmKey } from "../catalog.ts";
import { publishShaToPreview } from "../kv-publish.ts";
import { pkgRoot } from "../paths.ts";
import { awsFromEnvOrDevVars, putIfMissing } from "../r2.ts";
import { shortShaOfBytes } from "../sha.ts";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "bundling:upload-teavm" });

function teavmBuildDir(): string {
  // build-teavm writes under packages/bundling/dist/teavm/current/.
  const dir = join(pkgRoot(), "dist", "teavm", "current");
  if (!existsSync(dir)) {
    throw new Error(
      `upload-teavm: ${dir} missing - run \`build-teavm\` first.`,
    );
  }
  return dir;
}

export async function uploadTeavm(): Promise<void> {
  const aws = awsFromEnvOrDevVars();
  const distDir = teavmBuildDir();

  // Compute the shared sha from compiler.wasm.gz.
  const primary = join(distDir, "compiler.wasm.gz");
  if (!existsSync(primary)) {
    throw new Error(
      `upload-teavm: ${primary} missing - run \`build-teavm\` first.`,
    );
  }
  const sha = shortShaOfBytes(readFileSync(primary));
  log.info(`  teavm bundle sha: ${sha}`);

  let failed = false;
  for (const { name, contentType } of TEAVM_FILES) {
    const local = join(distDir, name);
    if (!existsSync(local)) {
      log.info(
        `  ${name}  SKIP  (not in ${distDir} - run \`build-teavm\` first)`,
      );
      continue;
    }
    const bytes = readFileSync(local);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const key = teavmKey(sha, name);
    try {
      const result = await putIfMissing({
        aws,
        bucket: R2_BUCKET,
        key,
        bytes,
        contentType,
        sha256,
      });
      const size = statSync(local).size;
      if (result.uploaded) {
        log.info(
          `  ${name}  PUT  (${(size / 1024 / 1024).toFixed(1)} MB, sha256=${sha256.slice(0, 12)}…) → r2://${R2_BUCKET}/${key}`,
        );
      } else {
        log.info(`  ${name}  SKIP  (already at r2://${R2_BUCKET}/${key})`);
      }
    } catch (err) {
      log.error(`  ${name}  FAILED  ${(err as Error).message}`);
      failed = true;
    }
  }

  if (failed) throw new Error("upload-teavm: one or more uploads failed");
  await publishShaToPreview({ kind: "teavm", sha });
}
