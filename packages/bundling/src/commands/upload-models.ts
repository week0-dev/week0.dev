// Push every `.glb` in `packages/models/generated/` to R2 under
// `models/<sha>/<filename>`. `<sha>` is the sorted-concat sha of the
// full directory (same convention as ristretto's `dist/`) so a stable
// set of models always hashes identically and KV promotion is
// idempotent. After uploads land, writes the sha through to KV
// `bundles:channels:preview:models`.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { logger } from "@week0/logging";
import { MODEL_CONTENT_TYPE, R2_BUCKET, modelsKey } from "../catalog.ts";
import { publishShaToPreview } from "../kv-publish.ts";
import { modelsGeneratedDir } from "../paths.ts";
import { awsFromEnvOrDevVars, putIfMissing } from "../r2.ts";
import { shortShaOfDir } from "../sha.ts";

const log = logger.child({ scope: "bundling:upload-models" });

export async function uploadModels(): Promise<void> {
  const dir = modelsGeneratedDir();
  if (!existsSync(dir)) {
    throw new Error(
      `upload-models: ${dir} missing - run \`build-models\` (or \`pnpm --filter @week0/models build\`) first.`,
    );
  }

  const glbs = readdirSync(dir)
    .filter((n) => n.endsWith(".glb"))
    .sort();
  if (glbs.length === 0) {
    throw new Error(
      `upload-models: no *.glb files in ${dir} - nothing to upload.`,
    );
  }

  // Hash the directory (not a single file) so adding a model bumps
  // the sha and immediately invalidates any cached manifest. Matches
  // ristretto's content-addressing.
  const sha = shortShaOfDir(dir);
  log.info(`  models bundle sha: ${sha}  (${glbs.length} file(s))`);

  const aws = awsFromEnvOrDevVars();
  let failed = false;

  for (const name of glbs) {
    const local = join(dir, name);
    const bytes = readFileSync(local);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const key = modelsKey(sha, name);
    try {
      const result = await putIfMissing({
        aws,
        bucket: R2_BUCKET,
        key,
        bytes,
        contentType: MODEL_CONTENT_TYPE,
        sha256,
      });
      const size = statSync(local).size;
      if (result.uploaded) {
        log.info(
          `  ${name}  PUT  (${(size / 1024).toFixed(1)} KB, sha256=${sha256.slice(0, 12)}…) → r2://${R2_BUCKET}/${key}`,
        );
      } else {
        log.info(`  ${name}  SKIP  (already at r2://${R2_BUCKET}/${key})`);
      }
    } catch (err) {
      log.error(`  ${name}  FAILED  ${(err as Error).message}`);
      failed = true;
    }
  }

  if (failed) throw new Error("upload-models: one or more uploads failed");
  await publishShaToPreview({ kind: "models", sha });
}
