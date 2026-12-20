import { createServerFn } from "@tanstack/solid-start";
import { requireAdmin } from "@week0/db/data";
import {
  BUNDLE_KINDS,
  BUNDLE_METADATA,
  BUNDLE_ROOT_PREFIX,
  KV_NAMESPACE_ID,
  bundleChannelKey,
  splitBundleKey,
  type BundleKind,
  type Channel,
} from "@week0/kv/keys";
import { createKvRestClient } from "@week0/kv/rest";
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
    const page = await r2.list({
      prefix: `${BUNDLE_ROOT_PREFIX}/${kind}/`,
      cursor,
    });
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

type RemoteManifests = {
  preview: Record<BundleKind, string | null>;
  prod: Record<BundleKind, string | null>;
};

const EMPTY_MANIFESTS: RemoteManifests = {
  preview: Object.fromEntries(BUNDLE_KINDS.map((k) => [k, null])) as Record<
    BundleKind,
    string | null
  >,
  prod: Object.fromEntries(BUNDLE_KINDS.map((k) => [k, null])) as Record<
    BundleKind,
    string | null
  >,
};

async function readRemoteManifests(env: {
  CLOUDFLARE_API_TOKEN?: string;
  R2_ACCOUNT_ID: string;
}): Promise<RemoteManifests> {
  if (!env.CLOUDFLARE_API_TOKEN) {
    throw new Error(
      "CLOUDFLARE_API_TOKEN not configured - add it to web/.dev.vars to see real Cloudflare KV state.",
    );
  }
  const client = createKvRestClient({
    apiToken: env.CLOUDFLARE_API_TOKEN,
    accountId: env.R2_ACCOUNT_ID,
    namespaceId: KV_NAMESPACE_ID,
  });
  async function readChannel(
    channel: Channel,
  ): Promise<Record<BundleKind, string | null>> {
    const entries = await Promise.all(
      BUNDLE_KINDS.map(
        async (kind) =>
          [kind, await client.get(bundleChannelKey(channel, kind))] as const,
      ),
    );
    return Object.fromEntries(entries) as Record<BundleKind, string | null>;
  }
  const [preview, prod] = await Promise.all([
    readChannel("preview"),
    readChannel("prod"),
  ]);
  return { preview, prod };
}

export const listBundles = createServerFn({ method: "GET" }).handler(
  async (): Promise<BundleInventory> => {
    await requireAdmin();
    const env = getEnv();
    const local = isLocal(env);

    const localManifest = local
      ? await kvFor(env.week0_kv).bundles.getManifestOrNull("preview")
      : null;

    let remote: RemoteManifests = EMPTY_MANIFESTS;
    let remoteKvError: string | undefined;
    try {
      remote = await readRemoteManifests(env);
    } catch (err) {
      remoteKvError = err instanceof Error ? err.message : String(err);
      log.warn({ err: remoteKvError }, "listBundles: remote KV read failed");
    }

    const kinds: BundleKindInventory[] = await Promise.all(
      BUNDLE_KINDS.map(async (kind): Promise<BundleKindInventory> => {
        const meta = BUNDLE_METADATA[kind];
        const base: BundleKindInventory = {
          kind,
          humanName: meta.humanName,
          humanDescription: meta.humanDescription,
          shas: {
            preview: remote.preview[kind],
            prod: remote.prod[kind],
            ...(local && { local: localManifest?.[kind] ?? null }),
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
            prefix: `${BUNDLE_ROOT_PREFIX}/${kind}/`,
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

    return { kinds, isLocal: local, remoteKvError };
  },
);
