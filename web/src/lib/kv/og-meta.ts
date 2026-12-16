// Typed wrapper around the KV namespace for OG image access tracking.
//
// Raw env.week0_kv is stringly-typed — any caller could write under any
// key and quietly collide with another feature. This wrapper stakes out
// the `og:lastAccess:` prefix as OG's territory and exposes a tight
// API: callers can only (a) record a hit, (b) read the last hit time,
// (c) iterate all entries, (d) forget one. No one reaches past it.

/** KV entry TTL. Entries auto-disappear after 90 days even if the cron
 * never runs. Cron purges earlier; this is the safety floor. */
const ACCESS_TTL_SECONDS = 60 * 60 * 24 * 90;

const PREFIX = "og:lastAccess:";

export class OgMetaKv {
  constructor(private readonly kv: KVNamespace) {}

  /** Record that `cacheKey` was served now. Returns a Promise so the
   * caller can choose to await (safer) or `ctx.waitUntil` (faster) —
   * TanStack Start route handlers don't surface the Worker ctx, so
   * most callers end up awaiting. */
  recordAccess(cacheKey: string): Promise<void> {
    return this.kv.put(PREFIX + cacheKey, String(Date.now()), {
      expirationTtl: ACCESS_TTL_SECONDS,
    });
  }

  async getLastAccess(cacheKey: string): Promise<number | null> {
    const raw = await this.kv.get(PREFIX + cacheKey);
    if (!raw) return null;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) ? n : null;
  }

  /** Iterate every tracked cache key with its last-access timestamp.
   * Pages through KV list under the hood (1000 keys/page). */
  async *listAll(): AsyncIterable<{ cacheKey: string; lastAccess: number }> {
    let cursor: string | undefined;
    for (;;) {
      const page = await this.kv.list({ prefix: PREFIX, cursor });
      for (const k of page.keys) {
        const raw = await this.kv.get(k.name);
        if (!raw) continue;
        const n = Number.parseInt(raw, 10);
        if (!Number.isFinite(n)) continue;
        yield {
          cacheKey: k.name.slice(PREFIX.length),
          lastAccess: n,
        };
      }
      if (page.list_complete) return;
      cursor = page.cursor;
    }
  }

  async forget(cacheKey: string): Promise<void> {
    await this.kv.delete(PREFIX + cacheKey);
  }
}
