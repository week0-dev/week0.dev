import { eq } from "drizzle-orm";
import { getDb } from "../client";
import { account, user, userConfig } from "../schema";

export type OwnUserExport = {
  id: string;
  name: string;
  email: string | null;
  emailVerified: boolean;
  image: string | null;
  isAnonymous: boolean;
  createdAt: number;
  updatedAt: number;
};

export type OwnAccountExport = {
  providerId: string;
  accountId: string;
  scope: string | null;
  createdAt: number;
};

export type OwnConfigExport = {
  themeKind: string | null;
  favoriteLightTheme: string | null;
  favoriteDarkTheme: string | null;
  systemPrompt: string | null;
  codeSystemPrompt: string | null;
  tabSize: number | null;
  showMarkdownCopy: boolean | null;
  hideTopbarInFullscreen: boolean | null;
  showHiddenCodeSections: boolean | null;
  showAdvanced: boolean | null;
  termsAcceptedAt: number | null;
  createdAt: number | null;
  updatedAt: number | null;
};

export type OwnExportBundle = {
  user: OwnUserExport;
  config: OwnConfigExport | null;
  accounts: OwnAccountExport[];
};

function toMs(d: Date | number | null | undefined): number {
  if (d == null) return 0;
  if (d instanceof Date) return d.getTime();
  const n = Number(d);
  return n < 1e12 ? n * 1000 : n;
}

// Drops every secret column: `accessToken`, `refreshToken`, `idToken`,
// `password`, `*ExpiresAt`. The exported dump is meant to be downloadable
// user-facing data, not a credential leak if the file ends up in Dropbox.
export async function readOwnExport(userId: string): Promise<OwnExportBundle> {
  const db = getDb();
  const [u] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!u) throw new Error("readOwnExport: user row missing");
  const [cfg] = await db
    .select()
    .from(userConfig)
    .where(eq(userConfig.userId, userId))
    .limit(1);
  const accounts = await db
    .select({
      providerId: account.providerId,
      accountId: account.accountId,
      scope: account.scope,
      createdAt: account.createdAt,
    })
    .from(account)
    .where(eq(account.userId, userId));
  return {
    user: {
      id: u.id,
      name: u.name,
      email: u.isAnonymous ? null : u.email,
      emailVerified: Boolean(u.emailVerified),
      image: u.image ?? null,
      isAnonymous: Boolean(u.isAnonymous),
      createdAt: toMs(u.createdAt),
      updatedAt: toMs(u.updatedAt),
    },
    config: cfg
      ? {
          themeKind: cfg.themeKind ?? null,
          favoriteLightTheme: cfg.favoriteLightTheme ?? null,
          favoriteDarkTheme: cfg.favoriteDarkTheme ?? null,
          systemPrompt: cfg.systemPrompt ?? null,
          codeSystemPrompt: cfg.codeSystemPrompt ?? null,
          tabSize: cfg.tabSize ?? null,
          showMarkdownCopy:
            typeof cfg.showMarkdownCopy === "boolean"
              ? cfg.showMarkdownCopy
              : null,
          hideTopbarInFullscreen:
            typeof cfg.hideTopbarInFullscreen === "boolean"
              ? cfg.hideTopbarInFullscreen
              : null,
          showHiddenCodeSections:
            typeof cfg.showHiddenCodeSections === "boolean"
              ? cfg.showHiddenCodeSections
              : null,
          showAdvanced:
            typeof cfg.showAdvanced === "boolean" ? cfg.showAdvanced : null,
          termsAcceptedAt:
            cfg.termsAcceptedAt != null ? toMs(cfg.termsAcceptedAt) : null,
          createdAt: cfg.createdAt != null ? toMs(cfg.createdAt) : null,
          updatedAt: cfg.updatedAt != null ? toMs(cfg.updatedAt) : null,
        }
      : null,
    accounts: accounts.map((a) => ({
      providerId: a.providerId,
      accountId: a.accountId,
      scope: a.scope ?? null,
      createdAt: toMs(a.createdAt),
    })),
  };
}
