import { getRequest, setResponseHeader } from "@tanstack/solid-start/server";
import { and, eq, sql } from "drizzle-orm";
import { getAuth } from "../auth";
import { getDb } from "../client";
import { getDbEnv } from "../env";
import { logger } from "@week0/logging";
import { account, user as userTable, userConfig } from "../schema";

// Every page load hits `requireUser`, so without this we'd
// write to D1 on every request. 15 minutes gives good granularity for the
// 30-day cleanup window while keeping D1 writes cheap.
const INTERACTION_WRITE_DEBOUNCE_MS = 15 * 60 * 1000;

const log = logger.child({ scope: "session" });

export type Theme = "light" | "dark";
export type ThemeKind = "light" | "dark" | "system";

export type SessionSummary = {
  userId: string;
  name: string;
  image: string | null;
  isAnonymous: boolean;
  isAdmin: boolean;
  /** When the underlying `user` row was created, in epoch ms. */
  userCreatedAt: number;
  /** Most recent interaction with the site for this user, in epoch ms,
   *  with a 15-minute write debounce (so the stored value lags live time
   *  by up to that much). For anonymous accounts this drives the deletion
   *  schedule shown in settings and used by `cleanupAnonymousUsers`. */
  userLastInteractionDebouncedAt: number;
  /** For anonymous accounts: epoch ms of the next scheduled cleanup cron
   *  run on or after this account's TTL boundary - the exact moment the
   *  account is projected to be deleted. Null for signed-in users (which
   *  are not subject to automatic deletion). Populated server-side so the
   *  client doesn't need to parse cron expressions. */
  userDeletionAt: number | null;
  /** Active mode. NULL = never set → default to dark. "system" = follow
   *  `prefers-color-scheme`. The active palette is derived:
   *  "light" → favoriteLightTheme; "dark" (or NULL) → favoriteDarkTheme;
   *  "system" → favorite for the system-reported kind. */
  themeKind: ThemeKind | null;
  systemPrompt: string | null;
  codeSystemPrompt: string | null;
  tabSize: number | null;
  showMarkdownCopy: boolean | null;
  hideTopbarInFullscreen: boolean | null;
  showHiddenCodeSections: boolean | null;
  showAdvanced: boolean | null;
  showContributing: boolean | null;
  favoriteLightTheme: string | null;
  favoriteDarkTheme: string | null;
  /** NULL means the user has not accepted the Terms of Service +
   *  Privacy Policy yet. Anonymous users are exempt; the client
   *  treats a NULL value as "show the acceptance modal" only when
   *  isAnonymous is false. */
  termsAcceptedAt: number | null;
} | null;

type AuthUser = {
  id: string;
  name: string;
  image: string | null;
  isAnonymous: boolean;
  /** epoch ms */
  createdAt: number;
  /** epoch ms - most recent interaction, after this request's debounced
   *  bump. May lag live time by up to the debounce window. */
  lastInteractionDebouncedAt: number;
};

export async function requireUser(): Promise<AuthUser> {
  const req = getRequest();
  const auth = getAuth();
  const existing = await auth.api.getSession({ headers: req.headers });
  if (existing) {
    log.debug(
      { userId: existing.user.id, isAnonymous: existing.user.isAnonymous },
      "requireUser: existing session",
    );
    const createdAt = toEpochMs(existing.user.createdAt);
    const lastInteractionDebouncedAt = await touchLastInteraction(
      existing.user.id,
      existing.user as {
        lastInteractionDebouncedAt?: Date | number | string | null;
      },
      createdAt,
    );
    return {
      id: existing.user.id,
      name: existing.user.name,
      image: existing.user.image ?? null,
      isAnonymous: Boolean(existing.user.isAnonymous),
      createdAt,
      lastInteractionDebouncedAt,
    };
  }
  log.info("requireUser: no session, creating anonymous user");
  const created = await auth.api.signInAnonymous({
    headers: req.headers,
    returnHeaders: true,
  });
  if (!created || !created.response)
    throw new Error("Failed to sign in anonymously");
  forwardSetCookies(created.headers);
  const createdAt = toEpochMs(created.response.user.createdAt);
  // Brand-new anonymous user: set the initial interaction marker directly,
  // no debounce, so the settings UI shows a correct deletion date on the
  // very first page view.
  const now = Date.now();
  await getDb()
    .update(userTable)
    .set({ lastInteractionDebouncedAt: new Date(now) })
    .where(eq(userTable.id, created.response.user.id));
  return {
    id: created.response.user.id,
    name: created.response.user.name,
    image: created.response.user.image ?? null,
    isAnonymous: true,
    createdAt,
    lastInteractionDebouncedAt: now,
  };
}

async function touchLastInteraction(
  userId: string,
  existingUser: {
    lastInteractionDebouncedAt?: Date | number | string | null;
  },
  createdAt: number,
): Promise<number> {
  const now = Date.now();
  const previous =
    existingUser.lastInteractionDebouncedAt != null
      ? toEpochMs(existingUser.lastInteractionDebouncedAt)
      : createdAt;
  if (now - previous < INTERACTION_WRITE_DEBOUNCE_MS) {
    return previous;
  }
  try {
    await getDb()
      .update(userTable)
      .set({ lastInteractionDebouncedAt: new Date(now) })
      .where(eq(userTable.id, userId));
    return now;
  } catch (err) {
    log.warn(
      { err, userId },
      "touchLastInteraction: write failed; keeping previous",
    );
    return previous;
  }
}

function toEpochMs(v: Date | number | string | undefined | null): number {
  if (v instanceof Date) return v.getTime();
  if (typeof v === "number") return v < 1e12 ? v * 1000 : v;
  if (typeof v === "string") {
    const n = Date.parse(v);
    return Number.isNaN(n) ? Date.now() : n;
  }
  return Date.now();
}

function forwardSetCookies(headers: Headers | undefined) {
  if (!headers) return;
  const cookies: string[] = [];
  const getter = (headers as Headers & { getSetCookie?: () => string[] })
    .getSetCookie;
  if (typeof getter === "function") {
    cookies.push(...getter.call(headers));
  } else {
    headers.forEach((value, key) => {
      if (key.toLowerCase() === "set-cookie") cookies.push(value);
    });
  }
  if (cookies.length === 0) return;
  log.debug({ count: cookies.length }, "forwarding Set-Cookie headers");
  setResponseHeader("set-cookie", cookies);
}

export async function summarizeSession(
  user: AuthUser,
): Promise<SessionSummary> {
  // One D1 round-trip: read user_config and simultaneously LEFT JOIN against
  // the user's GitHub account row, filtered to the admin ID from env.
  // `adminAccountId` is non-null iff this user is the admin. If
  // ADMIN_GITHUB_USER_ID is unset, force the join to miss. Anonymous users
  // can't match either way, but we still fetch their config.
  const adminId = user.isAnonymous
    ? ""
    : (getDbEnv().ADMIN_GITHUB_USER_ID ?? "");
  const rows = await getDb()
    .select({
      themeKind: userConfig.themeKind,
      systemPrompt: userConfig.systemPrompt,
      codeSystemPrompt: userConfig.codeSystemPrompt,
      tabSize: userConfig.tabSize,
      showMarkdownCopy: userConfig.showMarkdownCopy,
      hideTopbarInFullscreen: userConfig.hideTopbarInFullscreen,
      showHiddenCodeSections: userConfig.showHiddenCodeSections,
      showAdvanced: userConfig.showAdvanced,
      showContributing: userConfig.showContributing,
      favoriteLightTheme: userConfig.favoriteLightTheme,
      favoriteDarkTheme: userConfig.favoriteDarkTheme,
      termsAcceptedAt: userConfig.termsAcceptedAt,
      adminAccountId: account.id,
    })
    .from(userConfig)
    .leftJoin(
      account,
      and(
        eq(account.userId, userConfig.userId),
        eq(account.providerId, "github"),
        adminId ? eq(account.accountId, adminId) : sql`0`,
      ),
    )
    .where(eq(userConfig.userId, user.id));
  const row = rows[0];
  const themeKind: ThemeKind | null =
    row?.themeKind === "light" ||
    row?.themeKind === "dark" ||
    row?.themeKind === "system"
      ? row.themeKind
      : null;
  const systemPrompt = row?.systemPrompt ?? null;
  const codeSystemPrompt = row?.codeSystemPrompt ?? null;
  const tabSize =
    typeof row?.tabSize === "number" && Number.isInteger(row.tabSize)
      ? row.tabSize
      : null;
  const showMarkdownCopy =
    typeof row?.showMarkdownCopy === "boolean" ? row.showMarkdownCopy : null;
  const hideTopbarInFullscreen =
    typeof row?.hideTopbarInFullscreen === "boolean"
      ? row.hideTopbarInFullscreen
      : null;
  const showHiddenCodeSections =
    typeof row?.showHiddenCodeSections === "boolean"
      ? row.showHiddenCodeSections
      : null;
  const showAdvanced =
    typeof row?.showAdvanced === "boolean" ? row.showAdvanced : null;
  const showContributing =
    typeof row?.showContributing === "boolean" ? row.showContributing : null;
  const favoriteLightTheme =
    typeof row?.favoriteLightTheme === "string" ? row.favoriteLightTheme : null;
  const favoriteDarkTheme =
    typeof row?.favoriteDarkTheme === "string" ? row.favoriteDarkTheme : null;
  const termsAcceptedAt =
    row?.termsAcceptedAt instanceof Date
      ? row.termsAcceptedAt.getTime()
      : typeof row?.termsAcceptedAt === "number"
        ? row.termsAcceptedAt < 1e12
          ? row.termsAcceptedAt * 1000
          : row.termsAcceptedAt
        : null;
  const isAdmin = Boolean(row?.adminAccountId);
  return {
    userId: user.id,
    name: user.name,
    image: user.image,
    isAnonymous: user.isAnonymous,
    isAdmin,
    userCreatedAt: user.createdAt,
    userLastInteractionDebouncedAt: user.lastInteractionDebouncedAt,
    // Deletion date depends on env (cron string) that only `web/` knows;
    // the caller fills this in for anonymous users before returning.
    userDeletionAt: null,
    themeKind,
    systemPrompt,
    codeSystemPrompt,
    tabSize,
    showMarkdownCopy,
    hideTopbarInFullscreen,
    showHiddenCodeSections,
    showAdvanced,
    showContributing,
    favoriteLightTheme,
    favoriteDarkTheme,
    termsAcceptedAt,
  };
}

export async function writeFavoriteTheme(
  userId: string,
  kind: "light" | "dark",
  themeId: string | null,
) {
  const db = getDb();
  const now = new Date();
  const field = kind === "light" ? "favoriteLightTheme" : "favoriteDarkTheme";
  await db
    .insert(userConfig)
    .values({
      userId,
      [field]: themeId,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userConfig.userId,
      set: { [field]: themeId, updatedAt: now },
    });
}

export async function writeThemeKind(
  userId: string,
  themeKind: ThemeKind | null,
) {
  const db = getDb();
  const now = new Date();
  await db
    .insert(userConfig)
    .values({
      userId,
      themeKind,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userConfig.userId,
      set: { themeKind, updatedAt: now },
    });
}

export async function writeSystemPrompt(
  userId: string,
  systemPrompt: string | null,
) {
  const db = getDb();
  const now = new Date();
  await db
    .insert(userConfig)
    .values({
      userId,
      systemPrompt,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userConfig.userId,
      set: { systemPrompt, updatedAt: now },
    });
}

export async function writeTabSize(userId: string, tabSize: number | null) {
  const db = getDb();
  const now = new Date();
  await db
    .insert(userConfig)
    .values({
      userId,
      tabSize,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userConfig.userId,
      set: { tabSize, updatedAt: now },
    });
}

export async function writeShowMarkdownCopy(
  userId: string,
  showMarkdownCopy: boolean | null,
) {
  const db = getDb();
  const now = new Date();
  await db
    .insert(userConfig)
    .values({
      userId,
      showMarkdownCopy,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userConfig.userId,
      set: { showMarkdownCopy, updatedAt: now },
    });
}

export async function writeHideTopbarInFullscreen(
  userId: string,
  hideTopbarInFullscreen: boolean | null,
) {
  const db = getDb();
  const now = new Date();
  await db
    .insert(userConfig)
    .values({
      userId,
      hideTopbarInFullscreen,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userConfig.userId,
      set: { hideTopbarInFullscreen, updatedAt: now },
    });
}

export async function writeShowHiddenCodeSections(
  userId: string,
  showHiddenCodeSections: boolean | null,
) {
  const db = getDb();
  const now = new Date();
  await db
    .insert(userConfig)
    .values({
      userId,
      showHiddenCodeSections,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userConfig.userId,
      set: { showHiddenCodeSections, updatedAt: now },
    });
}

export async function writeShowAdvanced(
  userId: string,
  showAdvanced: boolean | null,
) {
  const db = getDb();
  const now = new Date();
  await db
    .insert(userConfig)
    .values({
      userId,
      showAdvanced,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userConfig.userId,
      set: { showAdvanced, updatedAt: now },
    });
}

export async function writeShowContributing(
  userId: string,
  showContributing: boolean | null,
) {
  const db = getDb();
  const now = new Date();
  await db
    .insert(userConfig)
    .values({
      userId,
      showContributing,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userConfig.userId,
      set: { showContributing, updatedAt: now },
    });
}

export async function writeCodeSystemPrompt(
  userId: string,
  codeSystemPrompt: string | null,
) {
  const db = getDb();
  const now = new Date();
  await db
    .insert(userConfig)
    .values({
      userId,
      codeSystemPrompt,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userConfig.userId,
      set: { codeSystemPrompt, updatedAt: now },
    });
}

export async function markTermsAccepted(userId: string): Promise<Date> {
  const db = getDb();
  const now = new Date();
  await db
    .insert(userConfig)
    .values({
      userId,
      termsAcceptedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userConfig.userId,
      set: { termsAcceptedAt: now, updatedAt: now },
    });
  return now;
}

/** Returns the current acceptance timestamp or null. Used by the
 * decline flow to double-check that the user hasn't already accepted
 * (e.g. two tabs, acceptance on one, decline on another) before taking
 * the destructive action. */
export async function readTermsAcceptedAt(
  userId: string,
): Promise<Date | null> {
  const [row] = await getDb()
    .select({ termsAcceptedAt: userConfig.termsAcceptedAt })
    .from(userConfig)
    .where(eq(userConfig.userId, userId))
    .limit(1);
  return row?.termsAcceptedAt ?? null;
}
