// Push built runtime bundles (jdk / practice-field) to R2.
// Content-addressed: the sha of `bundle.tar.gz` becomes the key
// segment. Idempotent via putIfMissing. After upload, writes the new
// sha through to KV `bundles:channels:preview:<kind>`.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { R2_BUCKET, RUNTIME_BUNDLES, runtimeBundleKey } from "../catalog.ts";
import type { BundleKind } from "@week0/kv/keys";
import { publishShaToPreview } from "../kv-publish.ts";
import { bundleDistPath } from "../paths.ts";
import { awsFromEnvOrDevVars, putIfMissing } from "../r2.ts";
import { shortShaOfBytes } from "../sha.ts";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "bundling:upload-runtime" });

export type UploadRuntimeOptions = {
  /** If set, only upload the bundle with this kind (e.g. "jdk"). The
   *  bundles.yml matrix shards publish one kind at a time; this filter
   *  lets each shard reuse the same command without touching other
   *  bundles' R2 keys. */
  kind?: BundleKind;
};

/** Compute the sha of a jdk/practice-field bundle by reading
 *  the tarball produced by its `build-*` command. Exported so the
 *  publish-jdk composite can hand the same sha to
 *  `upload-compile-classlib` (both must live under the same JDK sha
 *  for the admin UI's "object history" to group cleanly). */
export function readBuiltBundleSha(kind: BundleKind): string {
  const local = bundleDistPath(kind, "current");
  if (!existsSync(local)) {
    throw new Error(
      `readBuiltBundleSha(${kind}): ${local} missing - run \`build-${kind}\` first.`,
    );
  }
  return shortShaOfBytes(readFileSync(local));
}

export async function uploadRuntime(
  options: UploadRuntimeOptions = {},
): Promise<void> {
  const aws = awsFromEnvOrDevVars();
  let failed = false;

  const bundles = options.kind
    ? RUNTIME_BUNDLES.filter((b) => b.kind === options.kind)
    : RUNTIME_BUNDLES;
  if (options.kind && bundles.length === 0) {
    throw new Error(
      `upload-runtime: no bundle with kind="${options.kind}" in RUNTIME_BUNDLES.`,
    );
  }

  for (const { kind } of bundles) {
    const local = bundleDistPath(kind, "current");
    if (!existsSync(local)) {
      log.info(`  ${kind}  SKIP  (no local bundle - run build-${kind} first)`);
      continue;
    }

    const bytes = readFileSync(local);
    const sha = shortShaOfBytes(bytes);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const stat = statSync(local);
    const key = runtimeBundleKey(kind, sha);
    try {
      const result = await putIfMissing({
        aws,
        bucket: R2_BUCKET,
        key,
        bytes,
        contentType: "application/gzip",
        sha256,
      });
      if (result.uploaded) {
        log.info(
          `  ${kind}/${sha}  PUT  (${(stat.size / 1024 / 1024).toFixed(1)} MB, sha256=${sha256.slice(0, 12)}…) → r2://${R2_BUCKET}/${key}`,
        );
      } else {
        log.info(
          `  ${kind}/${sha}  SKIP  (already at r2://${R2_BUCKET}/${key})`,
        );
      }
      // Write-through to KV only after a successful (or idempotent)
      // upload. Failing shards don't advance the channel.
      await publishShaToPreview({ kind, sha });
    } catch (err) {
      log.error(`  ${kind}  FAILED  ${(err as Error).message}`);
      failed = true;
    }
  }

  if (failed) throw new Error("upload-runtime: one or more uploads failed");
}
