import { createServerFn } from "@tanstack/solid-start";
import * as v from "valibot";
import {
  markTermsAccepted,
  readTermsAcceptedAt,
  removeUser,
  requireUser,
  summarizeSession,
  writeCodeSystemPrompt,
  writeFavoriteTheme,
  writeHideTopbarInFullscreen,
  writeShowAdvanced,
  writeShowContributing,
  writeShowHiddenCodeSections,
  writeShowMarkdownCopy,
  writeSystemPrompt,
  writeTabSize,
  writeThemeKind,
} from "@week0/db/data";
import type { SessionSummary } from "@week0/db";
import { logger } from "@week0/logging";
import { anonymousDeletionAt } from "../../cron/cleanup";
import { getEnv } from "../../env";

const log = logger.child({ scope: "session" });

export const getSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<SessionSummary> => {
    const user = await requireUser();
    const summary = await summarizeSession(user);
    if (summary && summary.isAnonymous) {
      // Cron string lives in env; the computed date is what the settings
      // UI renders, so it must land before the client reads the summary.
      summary.userDeletionAt = anonymousDeletionAt(
        summary.userLastInteractionDebouncedAt,
        getEnv().ANON_CLEANUP_CRON,
      );
    }
    log.debug({ summary }, "getSession returning");
    return summary;
  },
);

// Theme mode. "system" = follow `prefers-color-scheme`; NULL = unset
// (consumers default to dark). The active palette is derived at render
// time from themeKind + favorites.
const SetThemeKindSchema = v.object({
  themeKind: v.nullable(v.picklist(["light", "dark", "system"])),
});

export const setThemeKind = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SetThemeKindSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    log.info(
      { userId: user.id, themeKind: data.themeKind },
      "setThemeKind: persisting active mode",
    );
    await writeThemeKind(user.id, data.themeKind);
    return { themeKind: data.themeKind };
  });

const SetFavoriteThemeSchema = v.object({
  kind: v.picklist(["light", "dark"]),
  themeId: v.nullable(v.pipe(v.string(), v.minLength(1), v.maxLength(128))),
});

export const setFavoriteTheme = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SetFavoriteThemeSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    log.info(
      { userId: user.id, kind: data.kind, themeId: data.themeId },
      "setFavoriteTheme: persisting favorite",
    );
    await writeFavoriteTheme(user.id, data.kind, data.themeId);
    return { kind: data.kind, themeId: data.themeId };
  });

const SetTabSizeSchema = v.object({
  tabSize: v.nullable(
    v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(64)),
  ),
});

export const setTabSize = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SetTabSizeSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    log.info(
      { userId: user.id, tabSize: data.tabSize },
      "setTabSize: persisting editor tab size",
    );
    await writeTabSize(user.id, data.tabSize);
    return { tabSize: data.tabSize };
  });

const SetShowMarkdownCopySchema = v.object({
  showMarkdownCopy: v.nullable(v.boolean()),
});

export const setShowMarkdownCopy = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SetShowMarkdownCopySchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    log.info(
      { userId: user.id, showMarkdownCopy: data.showMarkdownCopy },
      "setShowMarkdownCopy: persisting Copy Markdown visibility",
    );
    await writeShowMarkdownCopy(user.id, data.showMarkdownCopy);
    return { showMarkdownCopy: data.showMarkdownCopy };
  });

const SetHideTopbarInFullscreenSchema = v.object({
  hideTopbarInFullscreen: v.nullable(v.boolean()),
});

export const setHideTopbarInFullscreen = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SetHideTopbarInFullscreenSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    log.info(
      {
        userId: user.id,
        hideTopbarInFullscreen: data.hideTopbarInFullscreen,
      },
      "setHideTopbarInFullscreen: persisting fullscreen top-bar visibility",
    );
    await writeHideTopbarInFullscreen(user.id, data.hideTopbarInFullscreen);
    return { hideTopbarInFullscreen: data.hideTopbarInFullscreen };
  });

const SetShowHiddenCodeSectionsSchema = v.object({
  showHiddenCodeSections: v.nullable(v.boolean()),
});

export const setShowHiddenCodeSections = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SetShowHiddenCodeSectionsSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    log.info(
      {
        userId: user.id,
        showHiddenCodeSections: data.showHiddenCodeSections,
      },
      "setShowHiddenCodeSections: persisting hidden-code-sections reveal",
    );
    await writeShowHiddenCodeSections(user.id, data.showHiddenCodeSections);
    return { showHiddenCodeSections: data.showHiddenCodeSections };
  });

const SetShowAdvancedSchema = v.object({
  showAdvanced: v.nullable(v.boolean()),
});

export const setShowAdvanced = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SetShowAdvancedSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    log.info(
      { userId: user.id, showAdvanced: data.showAdvanced },
      "setShowAdvanced: persisting advanced-content reveal",
    );
    await writeShowAdvanced(user.id, data.showAdvanced);
    return { showAdvanced: data.showAdvanced };
  });

const SetShowContributingSchema = v.object({
  showContributing: v.nullable(v.boolean()),
});

export const setShowContributing = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SetShowContributingSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    log.info(
      { userId: user.id, showContributing: data.showContributing },
      "setShowContributing: persisting contributing-unit reveal",
    );
    await writeShowContributing(user.id, data.showContributing);
    return { showContributing: data.showContributing };
  });

// Caps the stored override so a pasted megabyte of text can't balloon the
// session summary; well above a realistic hand-authored prompt.
const SYSTEM_PROMPT_MAX = 8000;

const SetSystemPromptSchema = v.object({
  systemPrompt: v.nullable(v.pipe(v.string(), v.maxLength(SYSTEM_PROMPT_MAX))),
});

export const setSystemPrompt = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SetSystemPromptSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    // Empty/whitespace-only string == clear the override.
    const value = data.systemPrompt?.trim() ? data.systemPrompt : null;
    log.info(
      { userId: user.id, length: value?.length ?? 0 },
      "setSystemPrompt: persisting reading-copy system prompt",
    );
    await writeSystemPrompt(user.id, value);
    return { systemPrompt: value };
  });

const SetCodeSystemPromptSchema = v.object({
  codeSystemPrompt: v.nullable(
    v.pipe(v.string(), v.maxLength(SYSTEM_PROMPT_MAX)),
  ),
});

export const setCodeSystemPrompt = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SetCodeSystemPromptSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const value = data.codeSystemPrompt?.trim() ? data.codeSystemPrompt : null;
    log.info(
      { userId: user.id, length: value?.length ?? 0 },
      "setCodeSystemPrompt: persisting code-lesson system prompt",
    );
    await writeCodeSystemPrompt(user.id, value);
    return { codeSystemPrompt: value };
  });

// Hard, cascading delete of the signed-in user. All FKs that reference
// `user.id` are `onDelete: "cascade"`, so this wipes sessions, accounts,
// user_config, projects, quiz results, lesson_started/finished, custom
// themes, and placement rows in one go.
export const deleteOwnAccount = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await requireUser();
    log.info({ userId: user.id }, "deleteOwnAccount: hard cascade");
    await removeUser(user.id);
    return { ok: true as const };
  },
);

// Terms of Service + Privacy Policy acceptance. Anonymous users are
// exempt (the client never shows the gate for them), but we don't reject
// the call either - it's cheap and makes the fn safe to invoke from any
// session state.
export const acceptTermsOfService = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await requireUser();
    const acceptedAt = await markTermsAccepted(user.id);
    log.info({ userId: user.id }, "acceptTermsOfService");
    return { termsAcceptedAt: acceptedAt.getTime() };
  },
);

// Decline is destructive: the user has told us they won't agree to the
// terms, so we can't continue holding their row. We only act if terms
// are still unaccepted - if two tabs raced and another one accepted, we
// no-op rather than trash the account. After the delete, the browser's
// stale session cookie is harmless; the next request runs through
// `requireUser` which creates a fresh anonymous session.
export const declineTermsOfService = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await requireUser();
    if (user.isAnonymous) {
      log.warn({ userId: user.id }, "declineTermsOfService: anonymous no-op");
      return { deleted: false as const, reason: "anonymous" as const };
    }
    const alreadyAccepted = await readTermsAcceptedAt(user.id);
    if (alreadyAccepted) {
      log.warn(
        { userId: user.id, acceptedAt: alreadyAccepted.toISOString() },
        "declineTermsOfService: terms already accepted; not deleting",
      );
      return { deleted: false as const, reason: "already-accepted" as const };
    }
    log.info({ userId: user.id }, "declineTermsOfService: hard cascade");
    await removeUser(user.id);
    return { deleted: true as const };
  },
);
