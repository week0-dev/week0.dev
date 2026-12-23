// Write-through helper for upload commands. After a successful R2 PUT
// the caller wants the new sha to land in KV
// `bundles:channels:preview:<kind>`. This module wraps the REST client
// so that:
//
//   - Normal CI / local publish runs write through.
//   - `pnpm tsx packages/bundling/bin/cli.ts upload-* --no-kv` skips
//     the write (useful for local experimentation).
//   - `SKIP_KV_WRITETHROUGH=1` in env also skips (used by
//     `bundle-local`, which seeds miniflare KV separately via
//     `wrangler kv key put --local`).
//
// The dry-skip path never *loads* the REST client, so CI runs without
// `CLOUDFLARE_API_TOKEN` can still invoke local-only bundle commands.

import { bundleChannelKey, type BundleKind } from "@week0/kv/keys";
import { kvRestFromEnv } from "@week0/kv/rest";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "bundling:kv-publish" });

export type PreviewChannelWrite = {
  kind: BundleKind;
  sha: string;
};

/** Write a sha to `bundles:channels:preview:<kind>`. No-op (with a
 *  console log) when `SKIP_KV_WRITETHROUGH=1` or `--no-kv` is set.
 *  Called by every `upload-*` command after a successful PUT. */
export async function publishShaToPreview(
  write: PreviewChannelWrite,
): Promise<void> {
  if (shouldSkipKvWritethrough()) {
    log.info(
      `  (KV write-through skipped: bundles:channels:preview:${write.kind} = ${write.sha})`,
    );
    return;
  }
  const kv = kvRestFromEnv();
  const key = bundleChannelKey("preview", write.kind);
  await kv.put(key, write.sha);
  log.info(`  KV ${key} ← ${write.sha}`);
}

function shouldSkipKvWritethrough(): boolean {
  if (process.env.SKIP_KV_WRITETHROUGH === "1") return true;
  if (process.argv.includes("--no-kv")) return true;
  return false;
}
