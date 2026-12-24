// Push every file in `packages/webassembly/runtime/dist/` to R2 under
// `ristretto/<sha>/<file>`. Mirrors upload-teavm.ts - idempotent via
// putIfMissing, one PUT per file, KV write-through at the end.
//
// The source of truth on disk is `packages/webassembly/runtime/dist/`,
// populated by `build-ristretto` (local) or the ristretto bundles.yml
// shard (CI). We upload the full directory rather than a fixed file
// list so jco dep bumps that add new auxiliary cores or .d.ts files
// propagate to R2 without a catalog edit - `RUNTIME_WASM_CORES` only
// pins what the public route handler exposes.
//
// `<sha>` is the content hash of the entire dist/ tree (sorted
// relative-path TLV through one sha256). Stable across jco ordering
// so idempotent reruns of an unchanged build SKIP on R2 and write the
// same sha through to KV.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { logger } from "@week0/logging";
import {
  R2_BUCKET,
  RUNTIME_GLUE,
  RUNTIME_WASM_CORES,
  ristrettoKey,
  runtimeContentType,
} from "../catalog.ts";
import { publishShaToPreview } from "../kv-publish.ts";
import { runtimeDistDir } from "../paths.ts";
import { awsFromEnvOrDevVars, putIfMissing } from "../r2.ts";
import { shortShaOfDir } from "../sha.ts";

const log = logger.child({ scope: "bundling:upload-ristretto" });

export async function uploadRistretto(): Promise<void> {
  const dist = runtimeDistDir();
  if (!existsSync(dist)) {
    throw new Error(
      `upload-ristretto: ${dist} doesn't exist - run \`build-ristretto\` first.`,
    );
  }

  const files = readdirSync(dist, { withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => d.name)
    .sort();

  // Validate the public route handler contract: every file the route
  // exposes must exist locally before upload. Catches jco dep bumps
  // that silently dropped a core.
  for (const name of [RUNTIME_GLUE, ...RUNTIME_WASM_CORES]) {
    if (!files.includes(name)) {
      throw new Error(
        `upload-ristretto: ${name} missing from ${dist} but served by the bundles route - build output doesn't match catalog.`,
      );
    }
  }

  const sha = shortShaOfDir(dist);
  log.info(`  ristretto bundle sha: ${sha}`);

  const aws = awsFromEnvOrDevVars();
  let failed = false;

  for (const name of files) {
    const local = join(dist, name);
    const bytes = readFileSync(local);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const contentType = runtimeContentType(name);
    const key = ristrettoKey(sha, name);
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

  if (failed) throw new Error("upload-ristretto: one or more uploads failed");
  await publishShaToPreview({ kind: "ristretto", sha });
}
