import { createServerFn } from "@tanstack/solid-start";
import * as v from "valibot";
import {
  requireUser,
  summarizeSession,
  writeCodeSystemPrompt,
  writeFavoriteTheme,
  writeHideTopbarInFullscreen,
  writeShowMarkdownCopy,
  writeSystemPrompt,
  writeTabSize,
  writeThemeKind,
} from "@learnrobotics/db/data";
import type { SessionSummary } from "@learnrobotics/db";
import { logger } from "~/lib/logger";

const log = logger.child({ scope: "session" });

export const getSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<SessionSummary> => {
    const user = await requireUser();
    const summary = await summarizeSession(user);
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
  .validator((data: unknown) =>
    v.parse(SetHideTopbarInFullscreenSchema, data),
  )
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
