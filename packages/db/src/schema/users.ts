import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" })
    .notNull()
    .default(false),
  image: text("image"),
  isAnonymous: integer("is_anonymous", { mode: "boolean" })
    .notNull()
    .default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  // Refreshed by `requireUser` on each request with a 15-minute debounce
  // (so we don't write to D1 on every page view). Drives the anonymous-user
  // cleanup cutoff and the deletion-date shown to anonymous users in
  // settings. Nullable so pre-existing rows don't need a backfill; cleanup
  // falls back to `updatedAt` when NULL.
  lastInteractionDebouncedAt: integer("last_interaction_debounced_at", {
    mode: "timestamp",
  }),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

// Better Auth's per-provider OAuth storage. GitHub accounts live here with
// providerId = "github"; access/refresh tokens are stored per row.
// `accountId` is the provider's stable user ID (GitHub numeric id, Google
// subject, etc.) — matched directly for admin identification so we don't
// cache provider-local handles.
export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", {
      mode: "timestamp",
    }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", {
      mode: "timestamp",
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const userConfig = sqliteTable("user_config", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  // Active mode. "light" | "dark" | NULL (= follow system). The actual
  // palette comes from favoriteLightTheme / favoriteDarkTheme depending
  // on this plus the system preference when NULL.
  themeKind: text("theme_kind"),
  // Preferred light-kind palette id. NULL = fall back to a built-in default.
  favoriteLightTheme: text("favorite_light_theme"),
  // Preferred dark-kind palette id. NULL = fall back to a built-in default.
  favoriteDarkTheme: text("favorite_dark_theme"),
  // Overrides the default system prompt used by the reading-lesson
  // "copy as prompt" bundle. NULL = use DEFAULT_SYSTEM_PROMPT.
  systemPrompt: text("system_prompt"),
  // Overrides the default system prompt used by the code-lesson prompt
  // bundle. NULL = use DEFAULT_CODE_SYSTEM_PROMPT.
  codeSystemPrompt: text("code_system_prompt"),
  // Monaco / snippet indentation width. NULL = default (4).
  tabSize: integer("tab_size"),
  // Show the "Copy Markdown" button in lesson headers. NULL = default (true).
  showMarkdownCopy: integer("show_markdown_copy", { mode: "boolean" }),
  // Hide the top bar when the page is in fullscreen (peek on hover).
  // NULL = default (true).
  hideTopbarInFullscreen: integer("hide_topbar_in_fullscreen", {
    mode: "boolean",
  }),
  // Reveal lesson code regions fenced by // week0:startHide /
  // // week0:endHide. NULL = default (false — regions are hidden).
  showHiddenCodeSections: integer("show_hidden_code_sections", {
    mode: "boolean",
  }),
  // Reveal lesson content marked as advanced. NULL = default (false).
  showAdvanced: integer("show_advanced", { mode: "boolean" }),
  // Reveal hidden "Contributing" unit (authoring docs) in lesson nav.
  // NULL = default (false). Auto-flipped to true when a user lands on a
  // contributing lesson via direct link.
  showContributing: integer("show_contributing", { mode: "boolean" }),
  // When the user accepted the Terms of Service + Privacy Policy. NULL
  // means they have not accepted yet; the sign-in flow renders a
  // blocking modal until it's set. Anonymous accounts are exempt — the
  // gate only runs for non-anonymous users.
  termsAcceptedAt: integer("terms_accepted_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});
