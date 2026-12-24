import { createFileRoute, useRouter } from "@tanstack/solid-router";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  Show,
} from "solid-js";
import { Dynamic } from "solid-js/web";
import {
  DEFAULT_CODE_SYSTEM_PROMPT,
  DEFAULT_SYSTEM_PROMPT,
} from "@week0/markdown";
import { TopBar } from "~/components/TopBar/TopBar";
import {
  LANGUAGES,
  LANGUAGE_CODES,
  UnsupportedLanguagesNotice,
  type LanguageCode,
} from "~/i18n";
import { useSession, useSessionMutable } from "@week0/db";
import {
  deleteOwnAccount,
  setCodeSystemPrompt,
  setFavoriteTheme,
  setHideTopbarInFullscreen,
  setShowContributing,
  setShowMarkdownCopy,
  setSystemPrompt,
  setTabSize,
  setThemeKind,
} from "~/server/handlers/user/session";
import { clearAllLessonProgress } from "~/server/handlers/user/lesson-started";
import { authClient } from "~/lib/client/auth-client";
import { showModal, closeModal } from "@week0/ui";
import { DEFAULT_TAB_SIZE, useTheme } from "@week0/db";
import { builtinThemes, FavoriteSlot, ThemePickerModal } from "@week0/themes";
import {
  useLocale,
  useLocaleSwitcher,
  useLocalizedHref,
} from "@week0/i18n/hooks";
import { logger } from "@week0/logging";
import { m } from "@week0/i18n/messages";

const log = logger.child({ scope: "settings" });

export const Route = createFileRoute("/settings/")({
  component: Settings,
});

function Settings() {
  const session = useSession();
  const locale = useLocale();
  const localizeHref = useLocalizedHref();
  const switchLocale = useLocaleSwitcher();
  const current = (): LanguageCode => locale() as LanguageCode;
  const [selected, setSelected] = createSignal<LanguageCode>(current());
  const [pending, setPending] = createSignal(false);

  async function pick(code: LanguageCode) {
    log.info({ from: locale(), to: code }, "language pick");
    setSelected(code);
    if (code === locale()) {
      log.debug("language pick: same as current, no-op");
      return;
    }
    setPending(true);
    try {
      switchLocale(code);
      log.debug("setLocale invoked (Paraglide will navigate)");
    } finally {
      setPending(false);
    }
  }

  const {
    effectiveTheme,
    themeKind,
    favoriteLight,
    favoriteDark,
    setOptimisticSession,
  } = useTheme();
  const CATALOG = builtinThemes();

  type Mode = "system" | "light" | "dark";
  const modeValue = (): Mode => {
    const k = themeKind();
    if (k === "light" || k === "dark" || k === "system") return k;
    return "dark";
  };

  function pickMode(next: Mode) {
    const prev = modeValue();
    if (next === prev) return;
    log.info({ from: prev, to: next }, "theme mode pick");
    setOptimisticSession({ themeKind: next });
    setThemeKind({ data: { themeKind: next } }).catch((err) => {
      log.error({ err, next }, "setThemeKind failed; reverting");
      setOptimisticSession({ themeKind: prev });
    });
  }

  const activePaletteId = createMemo(() => {
    if (effectiveTheme() === "light") {
      return (
        favoriteLight() ?? CATALOG.find((t) => t.meta.kind === "light")!.meta.id
      );
    }
    return (
      favoriteDark() ?? CATALOG.find((t) => t.meta.kind === "dark")!.meta.id
    );
  });

  const [pickerOpen, setPickerOpen] = createSignal(false);
  const [pickerKindFilter, setPickerKindFilter] = createSignal<
    "light" | "dark" | null
  >(null);

  const filteredCatalog = createMemo(() => {
    const k = pickerKindFilter();
    if (!k) return CATALOG;
    return CATALOG.filter((t) => t.meta.kind === k);
  });

  // Picking a theme sets the favorite for its kind AND flips themeKind to
  // match. Optimistic override flips favoriteLight/Dark + themeKind
  // synchronously; HtmlThemeClassSync then applies the palette.
  function pickTheme(id: string, kind: "light" | "dark") {
    const prevThemeKind = themeKind();
    const prevFavorite = kind === "light" ? favoriteLight() : favoriteDark();
    const favoriteKey =
      kind === "light" ? "favoriteLightTheme" : "favoriteDarkTheme";
    setOptimisticSession({ [favoriteKey]: id, themeKind: kind });
    Promise.all([
      setFavoriteTheme({ data: { kind, themeId: id } }),
      setThemeKind({ data: { themeKind: kind } }),
    ]).catch((err) => {
      log.error({ err, id, kind }, "pickTheme failed; reverting");
      setOptimisticSession({
        [favoriteKey]: prevFavorite,
        themeKind: prevThemeKind,
      });
    });
  }

  function openPickerForKind(kind: "light" | "dark" | null) {
    setPickerKindFilter(kind);
    setPickerOpen(true);
  }

  const favoriteLightTheme = createMemo(() =>
    CATALOG.find(
      (t) =>
        t.meta.id ===
        (favoriteLight() ??
          CATALOG.find((x) => x.meta.kind === "light")!.meta.id),
    ),
  );
  const favoriteDarkTheme = createMemo(() =>
    CATALOG.find(
      (t) =>
        t.meta.id ===
        (favoriteDark() ??
          CATALOG.find((x) => x.meta.kind === "dark")!.meta.id),
    ),
  );

  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl px-6 py-12 space-y-10">
        <h1 class="text-4xl font-semibold tracking-tight">
          {m.settings_heading()}
        </h1>
        <section id="language" class="scroll-mt-20">
          <h2 class="text-xl font-medium mb-3">
            {m.settings_language_heading()}
          </h2>
          <div class="mb-4">
            <UnsupportedLanguagesNotice />
          </div>
          <div class="flex gap-6 rounded border border-background-offset">
            <ul class="flex w-48 shrink-0 flex-col border-r border-background-offset py-2">
              <For each={LANGUAGE_CODES}>
                {(code) => {
                  const entry = LANGUAGES[code];
                  const isActive = () => selected() === code;
                  return (
                    <li>
                      <button
                        type="button"
                        disabled={pending()}
                        class="flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-background-offset disabled:opacity-60"
                        classList={{
                          "bg-background-offset font-medium": isActive(),
                        }}
                        onClick={() => pick(code)}
                      >
                        <span aria-hidden="true">{entry.flag}</span>
                        <span>{entry.label}</span>
                      </button>
                    </li>
                  );
                }}
              </For>
            </ul>
            <div class="flex-1 p-6">
              <Dynamic component={LANGUAGES[selected()].description} />
            </div>
          </div>
        </section>

        <section id="appearance" class="scroll-mt-20 space-y-4">
          <h2 class="text-xl font-medium">Appearance</h2>
          <div class="space-y-2">
            <h3 class="text-base font-medium">Mode</h3>
            <div
              role="radiogroup"
              aria-label="Theme mode"
              class="inline-flex overflow-hidden rounded border border-background-offset"
            >
              <For each={["system", "light", "dark"] as const}>
                {(m) => (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={modeValue() === m}
                    class="px-3 py-1.5 text-sm border-r border-background-offset last:border-r-0 hover:bg-background-offset"
                    classList={{
                      "bg-background-offset font-medium": modeValue() === m,
                    }}
                    onClick={() => pickMode(m)}
                  >
                    {m === "system"
                      ? "Follow system"
                      : m === "light"
                        ? "Light"
                        : "Dark"}
                  </button>
                )}
              </For>
            </div>
            <p class="text-xs text-foreground-subtle">
              Follow system switches with your operating system's light/dark
              preference. Light or Dark pins the editor to that mode.
            </p>
          </div>
          <p class="text-sm text-foreground-muted">
            The light/dark toggle in the top bar flips between these two
            favorites. Browse all themes below.
          </p>
          <FavoriteSlot
            kind="light"
            theme={favoriteLightTheme()}
            onEdit={() => openPickerForKind("light")}
          />
          <FavoriteSlot
            kind="dark"
            theme={favoriteDarkTheme()}
            onEdit={() => openPickerForKind("dark")}
          />
          <div class="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openPickerForKind(null)}
              class="rounded border border-background-offset px-3 py-1 text-sm text-foreground-muted hover:bg-background-offset hover:text-foreground"
            >
              Browse all themes
            </button>
          </div>
          <ThemePickerModal
            open={pickerOpen()}
            onClose={() => setPickerOpen(false)}
            themes={filteredCatalog()}
            activeId={activePaletteId()}
            favoriteLight={favoriteLight() ?? undefined}
            favoriteDark={favoriteDark() ?? undefined}
            onSelect={(id) => {
              // If the picker is filtered to one kind, honor that; else
              // derive the kind from the picked theme.
              const pickedKind =
                pickerKindFilter() ??
                CATALOG.find((t) => t.meta.id === id)?.meta.kind;
              const resolved =
                pickedKind === "light" || pickedKind === "dark"
                  ? pickedKind
                  : "dark";
              void pickTheme(id, resolved);
            }}
            onSetFavorite={(id, kind) =>
              // High-contrast has no favorite slot of its own; like
              // onSelect above, it goes in the dark one.
              void pickTheme(id, kind === "light" ? "light" : "dark")
            }
          />
        </section>

        <TabSizeSection session={session} />

        <MarkdownCopySection session={session} />

        <FullscreenTopbarSection session={session} />

        <ContributingDocsSection session={session} />

        <AnonymousRetentionSection session={session} />

        <LessonProgressSection />

        <section id="prompts" class="space-y-8 scroll-mt-20">
          <h2 class="text-xl font-medium">{m.settings_prompts_heading()}</h2>
          <SystemPromptSection
            heading={m.settings_system_prompt_heading()}
            hint={m.settings_system_prompt_hint()}
            defaultText={DEFAULT_SYSTEM_PROMPT}
            saved={() => session()?.systemPrompt ?? null}
            save={async (value) => {
              const prev = session()?.systemPrompt ?? null;
              setOptimisticSession({ systemPrompt: value });
              try {
                const res = await setSystemPrompt({
                  data: { systemPrompt: value },
                });
                log.debug({ res }, "setSystemPrompt responded");
              } catch (err) {
                log.error({ err }, "setSystemPrompt failed; reverting");
                setOptimisticSession({ systemPrompt: prev });
                throw err;
              }
            }}
          />
          <SystemPromptSection
            heading={m.settings_code_system_prompt_heading()}
            hint={m.settings_code_system_prompt_hint()}
            defaultText={DEFAULT_CODE_SYSTEM_PROMPT}
            saved={() => session()?.codeSystemPrompt ?? null}
            save={async (value) => {
              const prev = session()?.codeSystemPrompt ?? null;
              setOptimisticSession({ codeSystemPrompt: value });
              try {
                const res = await setCodeSystemPrompt({
                  data: { codeSystemPrompt: value },
                });
                log.debug({ res }, "setCodeSystemPrompt responded");
              } catch (err) {
                log.error({ err }, "setCodeSystemPrompt failed; reverting");
                setOptimisticSession({ codeSystemPrompt: prev });
                throw err;
              }
            }}
          />
        </section>

        <ExportEverythingSection />

        <DeleteAccountSection />
      </main>
    </>
  );
}

type SystemPromptSectionProps = {
  heading: string;
  hint: string;
  defaultText: string;
  saved: () => string | null;
  save: (value: string | null) => Promise<void>;
};

function SystemPromptSection(props: SystemPromptSectionProps) {
  // Textarea pre-fills with the saved override if present, otherwise the
  // default. Whether we're "using custom" is determined by the saved value,
  // not the textarea contents - editing without saving doesn't flip the pill.
  const isCustom = () => props.saved() !== null;
  const [draft, setDraft] = createSignal(props.saved() ?? props.defaultText);
  const [pending, setPending] = createSignal(false);
  // Re-sync draft from saved when it changes externally (session loads
  // late, optimistic override settling, etc.). `on(..., { defer: true })`
  // skips the initial run so we don't clobber the signal's seed value.
  createEffect(
    on(
      () => props.saved(),
      (s) => setDraft(s ?? props.defaultText),
      { defer: true },
    ),
  );
  // Solid's `value` prop on <textarea> serializes to an HTML attribute,
  // which browsers ignore - the initial content has to be the child text.
  // Render draft as a child for SSR/hydration, and mirror draft → .value via
  // a ref for programmatic updates (e.g. the Reset button) so user typing
  // doesn't desync.
  let textareaRef: HTMLTextAreaElement | undefined;
  createEffect(() => {
    const v = draft();
    if (textareaRef && textareaRef.value !== v) textareaRef.value = v;
  });
  const draftMatchesSaved = createMemo(() => {
    const d = draft();
    const s = props.saved();
    if (s === null) return d.trim() === props.defaultText.trim();
    return d === s;
  });

  async function onSave() {
    const d = draft();
    // Saving the default text (or empty) clears the override.
    const value =
      d.trim() === "" || d.trim() === props.defaultText.trim() ? null : d;
    log.info(
      { hadOverride: isCustom(), nextLen: value?.length ?? 0 },
      "system prompt save",
    );
    setPending(true);
    try {
      await props.save(value);
    } catch (err) {
      log.error({ err }, "system prompt save failed");
      throw err;
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <div class="mb-3 flex items-center justify-between gap-3">
        <h3 class="text-base font-medium">{props.heading}</h3>
        <span
          class="rounded-full border px-2 py-0.5 text-xs"
          classList={{
            "border-diagnostic-success text-diagnostic-success": isCustom(),
            "border-background-offset text-foreground-muted": !isCustom(),
          }}
        >
          {isCustom()
            ? m.settings_system_prompt_using_custom()
            : m.settings_system_prompt_using_default()}
        </span>
      </div>
      <p class="mb-3 text-sm text-foreground-muted">{props.hint}</p>
      <textarea
        ref={textareaRef}
        class="block w-full min-h-[14rem] rounded border border-background-offset bg-background-offset p-3 font-mono text-sm leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary"
        onInput={(e) => setDraft(e.currentTarget.value)}
        spellcheck={false}
      >
        {draft()}
      </textarea>
      <div class="mt-3 flex items-center gap-2">
        <button
          type="button"
          disabled={pending() || draftMatchesSaved()}
          class="rounded border border-background-offset px-3 py-1.5 text-sm hover:bg-background-offset disabled:opacity-60"
          onClick={onSave}
        >
          {pending()
            ? m.settings_system_prompt_saving()
            : m.settings_system_prompt_save()}
          {!draftMatchesSaved() && !pending() ? (
            <span
              aria-label="unsaved changes"
              class="ml-1 text-diagnostic-error"
            >
              *
            </span>
          ) : null}
        </button>
        <button
          type="button"
          disabled={pending() || draft() === props.defaultText}
          class="rounded border border-background-offset px-3 py-1.5 text-sm hover:bg-background-offset disabled:opacity-60"
          onClick={() => setDraft(props.defaultText)}
        >
          {m.settings_system_prompt_reset()}
        </button>
      </div>
    </div>
  );
}

const TAB_PRESETS = [2, 4, 8] as const;
type TabPreset = (typeof TAB_PRESETS)[number];

function TabSizeSection(props: {
  session: () => { tabSize: number | null } | null | undefined;
}) {
  const setOptimisticSession = useSessionMutable();
  const saved = (): number | null => props.session()?.tabSize ?? null;
  // Default (4) is active when there's no saved value OR when saved is 4.
  const effective = (): number => saved() ?? DEFAULT_TAB_SIZE;
  const isPresetActive = (n: TabPreset) => effective() === n;
  const isCustomActive = () => {
    const s = saved();
    if (s === null) return false;
    return !TAB_PRESETS.includes(s as TabPreset);
  };
  const [showCustom, setShowCustom] = createSignal(isCustomActive());
  const [customDraft, setCustomDraft] = createSignal(
    isCustomActive() ? String(saved()) : "",
  );

  function pick(next: number | null) {
    const prev = saved();
    log.info({ from: prev, to: next }, "tab size pick");
    setOptimisticSession({ tabSize: next });
    setTabSize({ data: { tabSize: next } }).catch((err) => {
      log.error({ err }, "setTabSize failed; reverting");
      setOptimisticSession({ tabSize: prev });
    });
  }

  function saveCustom() {
    const parsed = Number.parseInt(customDraft(), 10);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 64) return;
    // Round-trip through the default - storing 4 as 4 (not NULL) is fine;
    // user can click the "4" preset to go back to the default.
    pick(parsed);
  }

  return (
    <section id="tab-size" class="scroll-mt-20">
      <h2 class="text-xl font-medium mb-3">Tab size</h2>
      <p class="mb-3 text-sm text-foreground-muted">
        Controls indentation width in the editor, snippet copy output, and the
        Format button.
      </p>
      <ul class="divide-y divide-background-offset rounded border border-background-offset">
        <For each={TAB_PRESETS}>
          {(n) => (
            <li>
              <button
                type="button"
                class="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-background-offset"
                classList={{
                  "bg-background-offset font-medium": isPresetActive(n),
                }}
                onClick={() => {
                  setShowCustom(false);
                  pick(n === DEFAULT_TAB_SIZE ? null : n);
                }}
              >
                <span>{n} spaces</span>
                {n === DEFAULT_TAB_SIZE ? (
                  <span class="text-xs text-foreground-muted">★ default</span>
                ) : null}
              </button>
            </li>
          )}
        </For>
        <li>
          <button
            type="button"
            class="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-background-offset"
            classList={{
              "bg-background-offset font-medium":
                isCustomActive() || showCustom(),
            }}
            onClick={() => {
              setShowCustom(true);
              if (!customDraft()) setCustomDraft(String(effective()));
            }}
          >
            <span>Custom{isCustomActive() ? ` (${saved()})` : ""}</span>
          </button>
        </li>
      </ul>
      <Show when={showCustom()}>
        <div class="mt-3 rounded border border-background-offset bg-background-offset p-3">
          <p class="text-sm text-foreground-muted">
            What on earth are you doing? 2, 4, and 8 are pretty much the only
            tab sizes you'll see in the world. I won't stop you though.
          </p>
          <div class="mt-3 flex items-center gap-2">
            <input
              type="number"
              min="1"
              max="64"
              value={customDraft()}
              onInput={(e) => setCustomDraft(e.currentTarget.value)}
              class="w-24 rounded border border-background-offset bg-background px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <button
              type="button"
              disabled={!isValidCustom(customDraft())}
              class="rounded border border-background-offset px-3 py-1.5 text-sm hover:bg-background-offset disabled:opacity-60"
              onClick={saveCustom}
            >
              Save
            </button>
          </div>
        </div>
      </Show>
    </section>
  );
}

function isValidCustom(s: string): boolean {
  const n = Number.parseInt(s, 10);
  return Number.isInteger(n) && n >= 1 && n <= 64;
}

function MarkdownCopySection(props: {
  session: () => { showMarkdownCopy: boolean | null } | null | undefined;
}) {
  const setOptimisticSession = useSessionMutable();
  // NULL = default (shown). Any explicit boolean is a user choice.
  const enabled = (): boolean => props.session()?.showMarkdownCopy ?? true;

  function toggle() {
    const prev = props.session()?.showMarkdownCopy ?? null;
    const next = !enabled();
    log.info({ from: enabled(), to: next }, "markdown copy toggle");
    setOptimisticSession({ showMarkdownCopy: next });
    setShowMarkdownCopy({ data: { showMarkdownCopy: next } }).catch((err) => {
      log.error({ err }, "setShowMarkdownCopy failed; reverting");
      setOptimisticSession({ showMarkdownCopy: prev });
    });
  }

  return (
    <section id="markdown-copy" class="scroll-mt-20">
      <h2 class="text-xl font-medium mb-3">Copy Markdown button</h2>
      <p class="mb-3 text-sm text-foreground-muted">
        Shows a "Copy Markdown" button in lesson headers that grabs the lesson's
        source for pasting into another tool.
      </p>
      <button
        type="button"
        role="switch"
        aria-checked={enabled()}
        onClick={toggle}
        class="inline-flex items-center gap-3 rounded border border-background-offset px-3 py-2 text-sm hover:bg-background-offset"
      >
        <span
          aria-hidden="true"
          class="relative inline-block h-5 w-9 rounded-full transition-colors"
          classList={{
            "bg-primary": enabled(),
            "bg-background-offset": !enabled(),
          }}
        >
          <span
            class="absolute top-0.5 h-4 w-4 rounded-full bg-background transition-all"
            classList={{
              "left-4": enabled(),
              "left-0.5": !enabled(),
            }}
          />
        </span>
        <span>{enabled() ? "Shown" : "Hidden"}</span>
      </button>
    </section>
  );
}

function FullscreenTopbarSection(props: {
  session: () => { hideTopbarInFullscreen: boolean | null } | null | undefined;
}) {
  const setOptimisticSession = useSessionMutable();
  // NULL = never asked → default (hide). Explicit boolean reflects their pick.
  const enabled = (): boolean =>
    props.session()?.hideTopbarInFullscreen ?? true;

  function toggle() {
    const prev = props.session()?.hideTopbarInFullscreen ?? null;
    const next = !enabled();
    log.info({ from: enabled(), to: next }, "hide topbar in fullscreen toggle");
    setOptimisticSession({ hideTopbarInFullscreen: next });
    setHideTopbarInFullscreen({
      data: { hideTopbarInFullscreen: next },
    }).catch((err) => {
      log.error({ err }, "setHideTopbarInFullscreen failed; reverting");
      setOptimisticSession({ hideTopbarInFullscreen: prev });
    });
  }

  return (
    <section id="fullscreen-topbar" class="scroll-mt-20">
      <h2 class="text-xl font-medium mb-3">Hide top bar in fullscreen</h2>
      <p class="mb-3 text-sm text-foreground-muted">
        When the page is fullscreened, slide the top bar out of the way. Hover
        near the top of the screen to peek it back.
      </p>
      <button
        type="button"
        role="switch"
        aria-checked={enabled()}
        onClick={toggle}
        class="inline-flex items-center gap-3 rounded border border-background-offset px-3 py-2 text-sm hover:bg-background-offset"
      >
        <span
          aria-hidden="true"
          class="relative inline-block h-5 w-9 rounded-full transition-colors"
          classList={{
            "bg-primary": enabled(),
            "bg-background-offset": !enabled(),
          }}
        >
          <span
            class="absolute top-0.5 h-4 w-4 rounded-full bg-background transition-all"
            classList={{
              "left-4": enabled(),
              "left-0.5": !enabled(),
            }}
          />
        </span>
        <span>{enabled() ? "Hidden in fullscreen" : "Always shown"}</span>
      </button>
    </section>
  );
}

function ContributingDocsSection(props: {
  session: () => { showContributing: boolean | null } | null | undefined;
}) {
  const setOptimisticSession = useSessionMutable();
  const enabled = (): boolean => props.session()?.showContributing ?? false;

  function toggle() {
    const prev = props.session()?.showContributing ?? null;
    const next = !enabled();
    log.info({ from: enabled(), to: next }, "show contributing toggle");
    setOptimisticSession({ showContributing: next });
    setShowContributing({ data: { showContributing: next } }).catch((err) => {
      log.error({ err }, "setShowContributing failed; reverting");
      setOptimisticSession({ showContributing: prev });
    });
  }

  return (
    <section id="contributing-docs" class="scroll-mt-20">
      <h2 class="text-xl font-medium mb-3">Show contributing documentation</h2>
      <p class="mb-3 text-sm text-foreground-muted">
        Reveal the Behind week0 unit - authoring conventions, our MDX variant,
        component guidelines - in the lesson nav and landing page. Flipped on
        automatically when you open a contributing lesson by direct link.
      </p>
      <button
        type="button"
        role="switch"
        aria-checked={enabled()}
        onClick={toggle}
        class="inline-flex items-center gap-3 rounded border border-background-offset px-3 py-2 text-sm hover:bg-background-offset"
      >
        <span
          aria-hidden="true"
          class="relative inline-block h-5 w-9 rounded-full transition-colors"
          classList={{
            "bg-primary": enabled(),
            "bg-background-offset": !enabled(),
          }}
        >
          <span
            class="absolute top-0.5 h-4 w-4 rounded-full bg-background transition-all"
            classList={{
              "left-4": enabled(),
              "left-0.5": !enabled(),
            }}
          />
        </span>
        <span>{enabled() ? "Shown" : "Hidden"}</span>
      </button>
    </section>
  );
}

function AnonymousRetentionSection(props: {
  session: () =>
    { isAnonymous: boolean; userDeletionAt: number | null } | null | undefined;
}) {
  const localizeHref = useLocalizedHref();
  // `userDeletionAt` is server-computed in getSession from the account's
  // last interaction + anonymous TTL + the cleanup cron configured in
  // wrangler.jsonc, so the displayed moment is the actual scheduled sweep
  // (not just the TTL boundary). Null for signed-in users.
  const isAnonymous = () => props.session()?.isAnonymous === true;
  const deletionAt = createMemo(() => {
    const s = props.session();
    if (!s || !s.isAnonymous || s.userDeletionAt == null) return null;
    return new Date(s.userDeletionAt);
  });

  const formatted = createMemo(() => {
    const d = deletionAt();
    if (!d) return null;

    // TODO: Should we pull locale from the site language? there's arguments
    // for and against, low priority regardless
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });
  });

  async function onGithub() {
    await authClient.signIn.social({
      provider: "github",
      callbackURL: localizeHref("/"),
    });
  }

  return (
    <Show when={isAnonymous()}>
      <section id="account-retention" class="scroll-mt-20">
        <h2 class="text-xl font-medium mb-3">Account retention</h2>
        <p class="mb-3 text-sm text-foreground-muted">
          Your account data will be deleted on{" "}
          <strong class="text-foreground">{formatted()}</strong>. This date
          rolls forward to 30 days after your most recent interaction with the
          site, then to the next scheduled cleanup run. Sign in with GitHub to
          save your data.
        </p>
        <button
          type="button"
          onClick={onGithub}
          class="inline-flex items-center gap-2 rounded border border-background-offset px-3 py-2 text-sm hover:bg-background-offset"
        >
          Sign in with GitHub
        </button>
      </section>
    </Show>
  );
}

function LessonProgressSection() {
  const router = useRouter();
  const [confirming, setConfirming] = createSignal(false);
  const [pending, setPending] = createSignal(false);
  const [result, setResult] = createSignal<string | null>(null);

  async function doClear() {
    setPending(true);
    try {
      const res = await clearAllLessonProgress();
      log.info({ res }, "clearAllLessonProgress");
      // Reset per-tab session-storage guards so revisits log fresh events.
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const key = sessionStorage.key(i);
        if (!key) continue;
        if (
          key.startsWith("lesson-started:") ||
          key.startsWith("lesson-finished:")
        ) {
          sessionStorage.removeItem(key);
        }
      }
      await router.invalidate();
      const parts: string[] = [];
      if (res.detached > 0) {
        parts.push(
          `${res.detached} lesson project${res.detached === 1 ? "" : "s"} moved to playground`,
        );
      }
      if (res.deletedQuizResults > 0) {
        parts.push(
          `${res.deletedQuizResults} quiz result${res.deletedQuizResults === 1 ? "" : "s"} deleted`,
        );
      }
      setResult(
        parts.length > 0 ? `Cleared. ${parts.join("; ")}.` : "Cleared.",
      );
      setConfirming(false);
    } catch (err) {
      log.error({ err }, "clearAllLessonProgress failed");
      setResult("Failed. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section id="lesson-progress" class="scroll-mt-20">
      <h2 class="text-xl font-medium mb-3">Lesson progress</h2>
      <p class="mb-3 text-sm text-foreground-muted">
        Clears every lesson's "in progress" marker on the home page and deletes
        every quiz result on your account (so questions you'd already answered
        correctly show up again on the next retake). Projects you created from a
        lesson stay available from the playground; revisiting the lesson starts
        from the starter again.
      </p>
      <div class="flex items-center gap-3">
        <Show
          when={confirming()}
          fallback={
            <button
              type="button"
              disabled={pending()}
              onClick={() => {
                setResult(null);
                setConfirming(true);
              }}
              class="rounded border border-background-offset px-3 py-2 text-sm hover:bg-background-offset disabled:opacity-60"
            >
              Clear all lesson progress
            </button>
          }
        >
          <button
            type="button"
            disabled={pending()}
            onClick={doClear}
            class="rounded border border-accent-danger bg-background-offset px-3 py-2 text-sm text-accent-danger hover:bg-background-offset disabled:opacity-60"
          >
            {pending() ? "Clearing…" : "Really clear"}
          </button>
          <button
            type="button"
            disabled={pending()}
            onClick={() => setConfirming(false)}
            class="rounded border border-background-offset px-3 py-2 text-sm hover:bg-background-offset disabled:opacity-60"
          >
            Cancel
          </button>
        </Show>
        <Show when={result()}>
          <span class="text-sm text-foreground-muted">{result()}</span>
        </Show>
      </div>
    </section>
  );
}

function ExportEverythingSection() {
  const localizeHref = useLocalizedHref();
  return (
    <section id="export-everything" class="scroll-mt-20">
      <h2 class="text-xl font-medium mb-3">Export everything</h2>
      <p class="mb-3 text-sm text-foreground-muted">
        Downloads a .zip of everything attached to your account, every project
        (one directory per project, source files unpacked at their original
        paths), your settings, lesson progress, quiz results, custom themes, and
        placement history. OAuth tokens and sign-in sessions are excluded.
      </p>
      <a
        href={localizeHref("/api/export")}
        download=""
        class="inline-block rounded border border-background-offset px-3 py-2 text-sm hover:bg-background-offset"
      >
        Download archive
      </a>
    </section>
  );
}

function DeleteAccountSection() {
  function openConfirm() {
    showModal(() => <DeleteAccountModal />, { size: "sm" });
  }

  return (
    <section id="delete-account" class="scroll-mt-20">
      <h2 class="text-xl font-medium mb-3">Delete account</h2>
      <p class="mb-3 text-sm text-foreground-muted">
        Permanently delete your account and everything attached to it. This
        includes saved projects, quiz results, lesson progress, custom themes,
        and sign-in sessions.
      </p>
      <button
        type="button"
        onClick={openConfirm}
        class="rounded border border-accent-danger px-3 py-2 text-sm text-accent-danger hover:bg-background-offset"
      >
        Delete account
      </button>
    </section>
  );
}

function DeleteAccountModal() {
  const localizeHref = useLocalizedHref();
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      await deleteOwnAccount();
      log.info("deleteOwnAccount: succeeded; signing out");
      try {
        await authClient.signOut();
      } catch (err) {
        log.warn({ err }, "signOut after account delete failed");
      }
      closeModal();
      window.location.href = localizeHref("/");
    } catch (err) {
      log.error({ err }, "deleteOwnAccount failed");
      setError("Couldn't delete your account. Please try again.");
      setPending(false);
    }
  }

  return (
    <div class="p-6">
      <h2 class="text-lg font-semibold">Delete account</h2>
      <p class="mt-3 text-sm text-foreground-muted">
        If you want to keep a copy of your work, use{" "}
        <strong>Export everything</strong> above to download it first.
      </p>
      <p class="mt-3 text-sm text-accent-danger">
        This is an irreversible action.
      </p>
      <Show when={error()}>
        <p class="mt-3 text-sm text-diagnostic-error">{error()}</p>
      </Show>
      <div class="mt-5 flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={pending()}
          onClick={() => closeModal()}
          class="rounded border border-background-offset px-3 py-2 text-sm hover:bg-background-offset disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={pending()}
          onClick={confirm}
          class="rounded border border-accent-danger bg-background-offset px-3 py-2 text-sm text-accent-danger hover:bg-background-offset disabled:opacity-60"
        >
          {pending() ? "Deleting…" : "Confirm Deletion"}
        </button>
      </div>
    </div>
  );
}
