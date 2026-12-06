import { getRequest, setResponseHeader } from "@tanstack/solid-start/server";
import { and, eq, sql } from "drizzle-orm";
import { getAuth } from "../auth";
import { getDb } from "../client";
import { getDbEnv } from "../env";
import { logger } from "../log";
import { account, userConfig } from "../schema";

const log = logger.child({ scope: "session" });

export type Theme = "light" | "dark";
export type ThemeKind = "light" | "dark" | "system";

export type SessionSummary = {
  userId: string;
  name: string;
  image: string | null;
  isAnonymous: boolean;
  isAdmin: boolean;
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
    return {
      id: existing.user.id,
      name: existing.user.name,
      image: existing.user.image ?? null,
      isAnonymous: Boolean(existing.user.isAnonymous),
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
  return {
    id: created.response.user.id,
    name: created.response.user.name,
    image: created.response.user.image ?? null,
    isAnonymous: true,
  };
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
    themeKind,
    systemPrompt,
    codeSystemPrompt,
    tabSize,
    showMarkdownCopy,
    hideTopbarInFullscreen,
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
