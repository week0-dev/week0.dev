// Worker-side typed wrappers around the shared KV namespace. Call sites
// never touch `env.week0_kv` directly — they go through `kvFor(kv)`,
// which exposes feature-scoped wrappers that each stake out a prefix.
// Adding a new KV feature adds a new wrapper and a new field on
// `kvFor`'s return type.

import {
  BUNDLE_KINDS,
  bundleChannelKey,
  OG_LAST_ACCESS_PREFIX,
  type BundleKind,
  type Channel,
} from "./keys";

// Mirrors the old `ACCESS_TTL_SECONDS` floor from
// web/src/lib/kv/og-meta.ts — 90 days, auto-expiry so entries
// disappear even if the cron never runs.
const OG_ACCESS_TTL_SECONDS = 60 * 60 * 24 * 90;

export class BundlesKv {
  constructor(private readonly kv: KVNamespace) {}

  async getSha(channel: Channel, kind: BundleKind): Promise<string | null> {
    return this.kv.get(bundleChannelKey(channel, kind));
  }

  /** Read every bundle kind's current sha for a channel. Any missing
   *  kind throws — `BUNDLE_METADATA` is exhaustive, so an unset sha
   *  means the publish pipeline hasn't landed that kind yet, which is
   *  a loud error in prod and only acceptable locally after a fresh
   *  `just bundle-local`. */
  async getManifest(channel: Channel): Promise<Record<BundleKind, string>> {
    const entries = await Promise.all(
      BUNDLE_KINDS.map(async (kind) => {
        const sha = await this.getSha(channel, kind);
        if (!sha) {
          throw new Error(
            `BundlesKv.getManifest: no sha for ${bundleChannelKey(channel, kind)} — publish pipeline hasn't written this kind yet.`,
          );
        }
        return [kind, sha] as const;
      }),
    );
    return Object.fromEntries(entries) as Record<BundleKind, string>;
  }

  /** Same as `getManifest` but returns nulls instead of throwing when a
   *  kind is missing. Used by the admin page where seeing "unset" is
   *  the point. */
  async getManifestOrNull(
    channel: Channel,
  ): Promise<Record<BundleKind, string | null>> {
    const entries = await Promise.all(
      BUNDLE_KINDS.map(
        async (kind) => [kind, await this.getSha(channel, kind)] as const,
      ),
    );
    return Object.fromEntries(entries) as Record<BundleKind, string | null>;
  }

  async setSha(channel: Channel, kind: BundleKind, sha: string): Promise<void> {
    await this.kv.put(bundleChannelKey(channel, kind), sha);
  }

  /** Copy every kind's sha from one channel to another. Used by
   *  `promote-prod`. Missing source kinds are skipped (consistent with
   *  `getManifestOrNull` — promotion of a partial preview is fine). */
  async promoteAll(from: Channel, to: Channel): Promise<void> {
    for (const kind of BUNDLE_KINDS) {
      const sha = await this.getSha(from, kind);
      if (sha) await this.setSha(to, kind, sha);
    }
  }
}

export class OgMetaKv {
  constructor(private readonly kv: KVNamespace) {}

  /** Record that `cacheKey` was served now. Returns a Promise so the
   *  caller can choose to await (safer) or `ctx.waitUntil` (faster) —
   *  TanStack Start route handlers don't surface the Worker ctx, so
   *  most callers end up awaiting. */
  recordAccess(cacheKey: string): Promise<void> {
    return this.kv.put(OG_LAST_ACCESS_PREFIX + cacheKey, String(Date.now()), {
      expirationTtl: OG_ACCESS_TTL_SECONDS,
    });
  }

  async getLastAccess(cacheKey: string): Promise<number | null> {
    const raw = await this.kv.get(OG_LAST_ACCESS_PREFIX + cacheKey);
    if (!raw) return null;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) ? n : null;
  }

  /** Iterate every tracked cache key with its last-access timestamp.
   *  Pages through KV list under the hood (1000 keys/page). */
  async *listAll(): AsyncIterable<{ cacheKey: string; lastAccess: number }> {
    let cursor: string | undefined;
    for (;;) {
      const page = await this.kv.list({
        prefix: OG_LAST_ACCESS_PREFIX,
        cursor,
      });
      for (const k of page.keys) {
        const raw = await this.kv.get(k.name);
        if (!raw) continue;
        const n = Number.parseInt(raw, 10);
        if (!Number.isFinite(n)) continue;
        yield {
          cacheKey: k.name.slice(OG_LAST_ACCESS_PREFIX.length),
          lastAccess: n,
        };
      }
      if (page.list_complete) return;
      cursor = page.cursor;
    }
  }

  async forget(cacheKey: string): Promise<void> {
    await this.kv.delete(OG_LAST_ACCESS_PREFIX + cacheKey);
  }
}

export type KvScope = {
  readonly bundles: BundlesKv;
  readonly ogMeta: OgMetaKv;
};

/** Factory. Takes the raw `KVNamespace` — the package deliberately has
 *  no business knowing the binding name. Call sites go
 *  `kvFor(env.week0_kv)`. */
export function kvFor(kv: KVNamespace): KvScope {
  return { bundles: new BundlesKv(kv), ogMeta: new OgMetaKv(kv) };
}
