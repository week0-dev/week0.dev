import { createServerFn } from "@tanstack/solid-start";
import { requireAdmin } from "@week0/db/data";
import {
  BUNDLE_KINDS,
  BUNDLE_METADATA,
  splitBundleKey,
  type BundleKind,
} from "@week0/kv/keys";
import { kvFor } from "@week0/kv/worker";
import { isLocal } from "@week0/utils/environment";
import type {
  BundleInventory,
  BundleKindInventory,
  BundleObject,
} from "@week0/bundling/dev-panel";
import { getEnv } from "~/server/env";
import { listBucketObjects } from "~/server/r2";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "admin-bundles" });

const R2_BUCKET = "learn-robotics-dev-storage";

// Enumerate `kind/**` in miniflare R2. Single call per kind - the
// bundle sets are tiny (< 20 files per kind), so one list page covers
// them.
async function listLocalObjects(
  r2: R2Bucket,
  kind: BundleKind,
): Promise<BundleObject[]> {
  const out: BundleObject[] = [];
  let cursor: string | undefined;
  do {
    const page = await r2.list({ prefix: `${kind}/`, cursor });
    for (const obj of page.objects) {
      const parsed = splitBundleKey(obj.key);
      if (!parsed || parsed.kind !== kind) continue;
      out.push({
        sha: parsed.sha,
        filename: parsed.file,
        size: obj.size,
        lastModified: obj.uploaded?.toISOString(),
      });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  out.sort((a, b) => {
    const am = a.lastModified ?? "";
    const bm = b.lastModified ?? "";
    return am < bm ? 1 : am > bm ? -1 : 0;
  });
  return out;
}

export const listBundles = createServerFn({ method: "GET" }).handler(
  async (): Promise<BundleInventory> => {
    await requireAdmin();
    const env = getEnv();
    const local = isLocal(env);
    const bundlesKv = kvFor(env.week0_kv).bundles;
    const [preview, prod] = await Promise.all([
      bundlesKv.getManifestOrNull("preview"),
      bundlesKv.getManifestOrNull("prod"),
    ]);

    const kinds: BundleKindInventory[] = await Promise.all(
      BUNDLE_KINDS.map(async (kind): Promise<BundleKindInventory> => {
        const meta = BUNDLE_METADATA[kind];
        const base: BundleKindInventory = {
          kind,
          humanName: meta.humanName,
          humanDescription: meta.humanDescription,
          shas: {
            preview: preview[kind],
            prod: prod[kind],
            ...(local && { local: preview[kind] }),
          },
        };

        if (local) {
          try {
            base.localObjects = await listLocalObjects(env.R2, kind);
          } catch (err) {
            base.localError = err instanceof Error ? err.message : String(err);
            log.warn(
              { kind, err: base.localError },
              "listBundles: local R2 list failed",
            );
          }
        }

        try {
          const raw = await listBucketObjects({
            bucket: R2_BUCKET,
            prefix: `${kind}/`,
          });
          const remoteObjects: BundleObject[] = raw
            .map((obj) => {
              const parsed = splitBundleKey(obj.key);
              if (!parsed || parsed.kind !== kind) return null;
              return {
                sha: parsed.sha,
                filename: parsed.file,
                size: obj.size,
                lastModified: obj.lastModified,
              } as BundleObject;
            })
            .filter((v): v is BundleObject => v !== null)
            .sort((a, b) => {
              const am = a.lastModified ?? "";
              const bm = b.lastModified ?? "";
              return am < bm ? 1 : am > bm ? -1 : 0;
            });
          base.remoteObjects = remoteObjects;
        } catch (err) {
          base.remoteError = err instanceof Error ? err.message : String(err);
          log.warn(
            { kind, err: base.remoteError },
            "listBundles: remote R2 list failed",
          );
        }

        return base;
      }),
    );

    return { kinds, isLocal: local };
  },
);
