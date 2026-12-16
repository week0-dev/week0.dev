import { createServerFn } from "@tanstack/solid-start";
import { requireAdmin } from "@week0/db/data";
import { BUNDLE_KINDS, BUNDLE_METADATA, type BundleKind } from "@week0/kv/keys";
import { kvFor } from "@week0/kv/worker";
import { getEnv } from "~/server/env";
import { listBucketObjects, type R2Object } from "~/server/r2";
import { logger } from "~/lib/logger";

const log = logger.child({ scope: "admin-bundles" });

const R2_BUCKET = "learn-robotics-dev-storage";

export type BundleObjectRow = R2Object & {
  sha: string;
  filename: string;
};

export type KindInventory = {
  kind: BundleKind;
  humanName: string;
  humanDescription: string;
  previewSha: string | null;
  prodSha: string | null;
  objects: BundleObjectRow[];
  error?: string;
};

export type BundleInventory = {
  kinds: KindInventory[];
};

function parseKeyForKind(
  kind: BundleKind,
  key: string,
): { sha: string; filename: string } | null {
  const prefix = `${kind}/`;
  if (!key.startsWith(prefix)) return null;
  const rest = key.slice(prefix.length);
  const slash = rest.indexOf("/");
  if (slash < 0) return null;
  return { sha: rest.slice(0, slash), filename: rest.slice(slash + 1) };
}

export const listBundles = createServerFn({ method: "GET" }).handler(
  async (): Promise<BundleInventory> => {
    await requireAdmin();
    const env = getEnv();
    const bundlesKv = kvFor(env.week0_kv).bundles;
    const [preview, prod] = await Promise.all([
      bundlesKv.getManifestOrNull("preview"),
      bundlesKv.getManifestOrNull("prod"),
    ]);

    const kinds: KindInventory[] = await Promise.all(
      BUNDLE_KINDS.map(async (kind) => {
        const meta = BUNDLE_METADATA[kind];
        try {
          const raw = await listBucketObjects({
            bucket: R2_BUCKET,
            prefix: `${kind}/`,
          });
          const objects: BundleObjectRow[] = raw
            .map((obj) => {
              const parsed = parseKeyForKind(kind, obj.key);
              if (!parsed) return null;
              return { ...obj, ...parsed };
            })
            .filter((v): v is BundleObjectRow => v !== null)
            .sort((a, b) => {
              const am = a.lastModified ?? "";
              const bm = b.lastModified ?? "";
              return am < bm ? 1 : am > bm ? -1 : 0;
            });
          return {
            kind,
            humanName: meta.humanName,
            humanDescription: meta.humanDescription,
            previewSha: preview[kind],
            prodSha: prod[kind],
            objects,
          };
        } catch (err) {
          log.warn(
            {
              kind,
              err: err instanceof Error ? err.message : String(err),
            },
            "listBundles: source failed",
          );
          return {
            kind,
            humanName: meta.humanName,
            humanDescription: meta.humanDescription,
            previewSha: preview[kind],
            prodSha: prod[kind],
            objects: [],
            error: err instanceof Error ? err.message : String(err),
          };
        }
      }),
    );

    return { kinds };
  },
);
