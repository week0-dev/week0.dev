// Weekly garbage-collection for OG images in R2.
//
// R2 doesn't expose last-access time, so we track it in KV via the
// OgMetaKv wrapper. Rules:
//   - Object never touched since upload and older than NEW_GRACE_MS:
//     delete. Prevents a race where an image was just written but
//     hasn't been hit yet.
//   - Object last touched more than STALE_MS ago: delete.
//   - Everything else: skip.

import { getEnv } from "../env";
import { kvFor } from "@week0/kv/worker";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "og-purge" });

const NEW_GRACE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const STALE_MS = 60 * 24 * 60 * 60 * 1000; // 60 days

export async function purgeStaleOgImages(): Promise<void> {
  const env = getEnv();
  const ogMeta = kvFor(env.week0_kv).ogMeta;
  const now = Date.now();
  let examined = 0;
  let deleted = 0;
  let kept = 0;

  let cursor: string | undefined;

  for (;;) {
    const page = (await env.R2.list({
      prefix: "og/",
      cursor,
    })) as R2Objects;

    for (const obj of page.objects) {
      examined += 1;
      const lastAccess = await ogMeta.getLastAccess(obj.key);
      const uploadedMs = obj.uploaded.getTime();
      let shouldDelete = false;
      if (lastAccess === null) {
        shouldDelete = now - uploadedMs > NEW_GRACE_MS;
      } else {
        shouldDelete = now - lastAccess > STALE_MS;
      }
      if (shouldDelete) {
        await env.R2.delete(obj.key);
        if (lastAccess !== null) await ogMeta.forget(obj.key);
        deleted += 1;
      } else {
        kept += 1;
      }
    }
    if (!page.truncated) break;
    cursor = page.cursor;
  }

  log.info({ examined, deleted, kept }, "og-purge: complete");
}
