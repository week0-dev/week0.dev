import { and, eq, lt, sql } from "drizzle-orm";
import { getDb, user } from "@week0/db/server";
import { getEnvironment } from "@week0/utils/environment";
import { getEnv } from "../env";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "cleanup" });

// How long an anonymous user can sit idle before the cron deletes it.
// Dev/preview get a tight window so you can watch the job work; prod keeps
// a month so anons who come back the next week don't lose state.
export function anonymousTtlMs(): number {
  if (getEnvironment(getEnv()) !== "production") {
    return 60 * 60 * 1000; // 1 hour
  }
  return 30 * 24 * 60 * 60 * 1000; // 30 days
}

/**
 * Earliest moment at or after `after` when a cron with `expr` would fire,
 * interpreted in UTC (matching Cloudflare Workers' scheduler). Only the two
 * cron shapes we actually configure in wrangler.jsonc are supported:
 *
 *   - `*\/N * * * *`  - every N minutes
 *   - `M H * * DOW`   - at HH:MM UTC on the given day-of-week (0-6 or
 *                       SUN-SAT; SUN = 0 = 7)
 *
 * Throws on anything else so an unsupported cron fails loud instead of
 * silently reporting the wrong deletion date.
 */
export function nextCronRun(cronExpression: string, after: Date): Date {
  const parts = cronExpression.trim().split(/\s+/);

  if (parts.length !== 5) {
    throw new Error(`nextCronRun: expected 5 fields, got "${cronExpression}"`);
  }

  // because of the length string we know the deconstruct will match this
  type Parts = [string, string, string, string, string];

  const [minField, hourField, domField, monField, dowField] = parts as Parts;

  const step = /^\*\/(\d+)$/.exec(minField);
  if (
    step &&
    hourField === "*" &&
    domField === "*" &&
    monField === "*" &&
    dowField === "*"
  ) {
    const stepMs = Number(step[1]) * 60 * 1000;
    const nextMs = Math.ceil(after.getTime() / stepMs) * stepMs;
    return new Date(nextMs);
  }

  if (
    /^\d+$/.test(minField) &&
    /^\d+$/.test(hourField) &&
    domField === "*" &&
    monField === "*"
  ) {
    const minute = Number(minField);
    const hour = Number(hourField);
    const targetDow = parseDayOfWeek(dowField);
    const candidate = new Date(after);
    candidate.setUTCHours(hour, minute, 0, 0);
    if (candidate.getTime() < after.getTime()) {
      candidate.setUTCDate(candidate.getUTCDate() + 1);
    }
    while (candidate.getUTCDay() !== targetDow) {
      candidate.setUTCDate(candidate.getUTCDate() + 1);
    }
    return candidate;
  }

  throw new Error(
    `nextCronRun: unsupported cron expression "${cronExpression}"`,
  );
}

const DOW_NAMES: Record<string, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

function parseDayOfWeek(field: string): number {
  if (/^\d+$/.test(field)) {
    const n = Number(field);
    if (n === 7) return 0; // many parsers accept 7 = Sunday
    if (n >= 0 && n <= 6) return n;
    throw new Error(`parseDayOfWeek: out of range "${field}"`);
  }
  const named = DOW_NAMES[field.toUpperCase()];
  if (named === undefined) {
    throw new Error(`parseDayOfWeek: unknown day "${field}"`);
  }
  return named;
}

/**
 * When an anonymous account whose last interaction was `lastInteractionMs`
 * is projected to be deleted, accounting for both the inactivity TTL and
 * the scheduled cleanup cron. Returns null if the cron is misconfigured -
 * caller should fall back to showing the TTL alone.
 */
export function anonymousDeletionAt(
  lastInteractionMs: number,
  cronExpr: string | undefined,
): number | null {
  const ttlExpiresAt = new Date(lastInteractionMs + anonymousTtlMs());
  if (!cronExpr) return ttlExpiresAt.getTime();

  try {
    return nextCronRun(cronExpr, ttlExpiresAt).getTime();
  } catch {
    // Unknown cron shape - fall back to the raw TTL boundary. We don't
    // want a config typo to crash the settings page.
    return ttlExpiresAt.getTime();
  }
}

export async function cleanupAnonymousUsers(): Promise<{ deleted: number }> {
  const cutoff = new Date(Date.now() - anonymousTtlMs());
  log.info({ cutoff: cutoff.toISOString() }, "cleanupAnonymousUsers: start");
  // Row is eligible when the effective "last seen" is older than cutoff.
  // Prefer `last_interaction_debounced_at` (bumped by `requireUser` on every
  // request, 15-min debounce); legacy rows fall back to `updated_at`.
  const effectiveLastSeen = sql`COALESCE(${user.lastInteractionDebouncedAt}, ${user.updatedAt})`;
  const result = await getDb()
    .delete(user)
    .where(and(eq(user.isAnonymous, true), lt(effectiveLastSeen, cutoff)))
    .returning({ id: user.id });
  log.info({ deleted: result.length }, "cleanupAnonymousUsers: done");
  return { deleted: result.length };
}
