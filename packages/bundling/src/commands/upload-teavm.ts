// Push locally-built teavm artifacts (from `build-teavm`) to R2 under
// `teavm/<pin>/<filename>`. Replaces the old `mirror-teavm` command,
// which fetched from teavm.org/playground — we now build our own from
// `vendor/teavm-javac`, so we also publish our own.
//
// Idempotent via putIfMissing. Four artifacts per pin.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { R2_BUCKET, TEAVM_FILES, TEAVM_PIN, teavmKey } from "../catalog.ts";
import { pkgRoot } from "../paths.ts";
import { awsFromEnvOrDevVars, putIfMissing } from "../r2.ts";

export async function uploadTeavm(): Promise<void> {
  const aws = awsFromEnvOrDevVars();
  const distDir = join(pkgRoot(), "dist", "teavm", TEAVM_PIN);
  let failed = false;

  for (const { name, contentType } of TEAVM_FILES) {
    const local = join(distDir, name);
    if (!existsSync(local)) {
      console.log(
        `  ${name}  SKIP  (not in ${distDir} — run \`build-teavm\` first)`,
      );
      continue;
    }
    const bytes = readFileSync(local);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const key = teavmKey(name);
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
        console.log(
          `  ${name}  PUT  (${(size / 1024 / 1024).toFixed(1)} MB, sha256=${sha256.slice(0, 12)}…) → r2://${R2_BUCKET}/${key}`,
        );
      } else {
        console.log(
          `  ${name}  SKIP  (already at r2://${R2_BUCKET}/${key})`,
        );
      }
    } catch (err) {
      console.error(`  ${name}  FAILED  ${(err as Error).message}`);
      failed = true;
    }
  }

  if (failed) throw new Error("upload-teavm: one or more uploads failed");
}
