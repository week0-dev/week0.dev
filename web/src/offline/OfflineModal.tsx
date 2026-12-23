// Two-pane offline modal:
//
//   Left: collapsible Units → Chapters → Lessons tree. Every row shows
//         a tri-state status glyph, label, byte count, and a Download
//         button. Expanders live on units + chapters only; lessons are
//         leaves.
//   Right: DependenciesPanel showing the bundle deps for whatever row
//         is currently focused/hovered. Lists each required BundleKind
//         with its human name + description + size + presence dot.
//
// Status is driven by the hook family in `./hooks.ts`
// (`createLessonStatus` / `createChapterStatus` / `createUnitStatus` /
// `createBundleStatus`) which listens on the SW's `PROGRESS_CHANNEL`
// BroadcastChannel and re-reads IDB on every ping. The imperative
// download handlers also call `markOfflineChanged()` on completion so
// the UI flips without waiting on the SW ping (prefetches terminate in
// `@week0/offline` IDB tables, not Workbox caches, so no `CACHED`
// broadcast would otherwise fire).

import {
  createEffect,
  createMemo,
  createResource,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import { Portal } from "solid-js/web";
import { CloseIcon } from "@week0/icons/CloseIcon";
import { CloudDownloadIcon } from "@week0/icons/CloudDownloadIcon";
import { MobileIcon } from "@week0/icons/MobileIcon";
import { content } from "@week0/content";
import type {
  IndexedUnit,
  IndexedChapter,
  IndexedLesson,
} from "@week0/content";
import * as offlinePrefetch from "@week0/offline/prefetch";
import { BUNDLE_METADATA, type BundleKind } from "@week0/kv/keys";
import { logger } from "@week0/logging";
import { useLocale } from "@week0/i18n/hooks";
import {
  createBundleStatus,
  createChapterStatus,
  createLessonStatus,
  createUnitStatus,
  markOfflineChanged,
  prefetchContext,
} from "./hooks";
import {
  canPrompt,
  firePrompt,
  isInstalled,
  isIOSStandaloneCapable,
} from "./install-prompt-store";

const log = logger.child({ scope: "offline.modal" });

type TriState = "none" | "partial" | "full";

type ManifestResponse = {
  teavm?: string;
  ristretto?: string;
  jdk?: string;
  "practice-field"?: string;
  models?: string;
  sizes?: Partial<Record<BundleKind, number>>;
};

type Selection =
  | { kind: "all" }
  | { kind: "unit"; unitSlug: string }
  | { kind: "chapter"; unitSlug: string; chapterSlug: string }
  | {
      kind: "lesson";
      unitSlug: string;
      chapterSlug: string;
      lessonSlug: string;
      lessonId: string;
    };

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

async function fetchBundleManifest(): Promise<ManifestResponse> {
  if (typeof fetch === "undefined") return {};
  try {
    const resp = await fetch("/api/bundles/manifest", {
      credentials: "same-origin",
    });
    if (!resp.ok) return {};
    return (await resp.json()) as ManifestResponse;
  } catch {
    return {};
  }
}

export function OfflineModal(props: { open: boolean; onClose: () => void }) {
  const locale = useLocale();
  const [bundleManifest] = createResource<ManifestResponse, boolean>(
    () => props.open,
    (open) => (open ? fetchBundleManifest() : ({} as ManifestResponse)),
    { initialValue: {} as ManifestResponse },
  );
  const [lessonManifest] = createResource(
    () => props.open,
    async (open) => (open ? await content.loadLessonManifest() : null),
    { initialValue: null },
  );

  const units = createMemo<readonly IndexedUnit[]>(() => {
    try {
      return content.index.get(locale()).units;
    } catch (err) {
      log.warn({ err }, "modal: enumerate units failed");
      return [];
    }
  });

  const [expandedUnits, setExpandedUnits] = createSignal<ReadonlySet<string>>(
    new Set(),
  );
  const [expandedChapters, setExpandedChapters] = createSignal<
    ReadonlySet<string>
  >(new Set());

  function toggleUnit(slug: string) {
    setExpandedUnits((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }
  function toggleChapter(key: string) {
    setExpandedChapters((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const [selection, setSelection] = createSignal<Selection>({ kind: "all" });
  const [busy, setBusy] = createSignal<string | null>(null);
  const [progressLabel, setProgressLabel] = createSignal<string | null>(null);
  const [progress, setProgress] = createSignal<{ done: number; total: number }>(
    { done: 0, total: 0 },
  );

  // Close on Escape.
  createEffect(() => {
    if (!props.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  // Resolve per-unit size totals from the lesson manifest (Vite plugin
  // output). Falls back to 0 when the manifest is unavailable in dev.
  function unitBytes(unitSlug: string): number {
    const m = lessonManifest();
    if (!m) return 0;
    const u = m.units.find((x) => x.slug === unitSlug);
    return u?.total ?? 0;
  }
  function chapterBytes(unitSlug: string, chapterSlug: string): number {
    const m = lessonManifest();
    if (!m) return 0;
    const u = m.units.find((x) => x.slug === unitSlug);
    if (!u) return 0;
    const c = u.chapters.find((x) => x.slug === chapterSlug);
    return c?.total ?? 0;
  }
  function lessonBytes(
    unitSlug: string,
    chapterSlug: string,
    lessonSlug: string,
  ): number {
    const m = lessonManifest();
    if (!m) return 0;
    const u = m.units.find((x) => x.slug === unitSlug);
    const c = u?.chapters.find((x) => x.slug === chapterSlug);
    const l = c?.lessons.find((x) => x.slug === lessonSlug);
    return l?.bytes ?? 0;
  }

  const totalLessonBytes = createMemo(() => lessonManifest()?.total ?? 0);
  const totalBundleBytes = createMemo(() => {
    const sizes = bundleManifest().sizes ?? {};
    let total = 0;
    for (const v of Object.values(sizes)) {
      if (typeof v === "number") total += v;
    }
    return total;
  });

  // Compute the union of bundle kinds for the current selection.
  const [selectedBundles, setSelectedBundles] = createSignal<
    readonly BundleKind[]
  >([]);
  createEffect(() => {
    const sel = selection();
    const loc = locale();
    void loc;
    (async () => {
      try {
        if (sel.kind === "all") {
          const all = new Set<BundleKind>();
          for (const unit of units()) {
            const assets = await content.unitAssets(unit.slug, loc);
            for (const a of assets) for (const b of a.bundles) all.add(b);
          }
          setSelectedBundles(Array.from(all));
          return;
        }
        if (sel.kind === "unit") {
          const assets = await content.unitAssets(sel.unitSlug, loc);
          const set = new Set<BundleKind>();
          for (const a of assets) for (const b of a.bundles) set.add(b);
          setSelectedBundles(Array.from(set));
          return;
        }
        if (sel.kind === "chapter") {
          const assets = await content.chapterAssets(
            sel.unitSlug,
            sel.chapterSlug,
            loc,
          );
          const set = new Set<BundleKind>();
          for (const a of assets) for (const b of a.bundles) set.add(b);
          setSelectedBundles(Array.from(set));
          return;
        }
        // lesson
        const index = content.index.get(loc);
        const hit = content.findLesson(
          index,
          sel.unitSlug,
          sel.chapterSlug,
          sel.lessonSlug,
        );
        if (!hit) {
          setSelectedBundles([]);
          return;
        }
        const assets = await content.lessonAssets(hit.lesson, loc);
        setSelectedBundles(assets.bundles);
      } catch {
        setSelectedBundles([]);
      }
    })();
  });

  async function onDownloadAll() {
    if (busy()) return;
    setBusy("all");
    setProgressLabel("Downloading every lesson");
    log.info("modal: Download all");
    try {
      await offlinePrefetch.prefetchAll(
        prefetchContext(locale(), { priority: "high" }),
      );
    } finally {
      setBusy(null);
      setProgressLabel(null);
      setProgress({ done: 0, total: 0 });
      markOfflineChanged();
    }
  }

  async function onDownloadUnit(unitSlug: string) {
    if (busy()) return;
    setBusy(`unit:${unitSlug}`);
    setProgressLabel(`Downloading unit ${unitSlug}`);
    try {
      await offlinePrefetch.prefetchUnit(
        unitSlug,
        prefetchContext(locale(), { priority: "high" }),
      );
    } finally {
      setBusy(null);
      setProgressLabel(null);
      setProgress({ done: 0, total: 0 });
      markOfflineChanged();
    }
  }

  async function onDownloadChapter(unitSlug: string, chapterSlug: string) {
    if (busy()) return;
    setBusy(`chapter:${unitSlug}/${chapterSlug}`);
    setProgressLabel(`Downloading chapter ${chapterSlug}`);
    try {
      await offlinePrefetch.prefetchChapter(
        unitSlug,
        chapterSlug,
        prefetchContext(locale(), { priority: "high" }),
      );
    } finally {
      setBusy(null);
      setProgressLabel(null);
      setProgress({ done: 0, total: 0 });
      markOfflineChanged();
    }
  }

  async function onDownloadLesson(lesson: IndexedLesson) {
    if (busy()) return;
    setBusy(`lesson:${lesson.id}`);
    setProgressLabel(`Downloading ${lesson.title}`);
    try {
      const assets = await content.lessonAssets(lesson, locale());
      await offlinePrefetch.prefetchLesson(
        assets,
        prefetchContext(locale(), { priority: "high" }),
      );
    } finally {
      setBusy(null);
      setProgressLabel(null);
      setProgress({ done: 0, total: 0 });
      markOfflineChanged();
    }
  }

  async function onInstall() {
    const outcome = await firePrompt();
    log.info({ outcome }, "modal: install outcome");
  }

  return (
    <Show when={props.open}>
      <Portal>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Offline access"
          class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:items-center"
          style={{ "background-color": "rgba(0, 0, 0, 0.6)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) props.onClose();
          }}
        >
          <div
            class="relative flex max-h-[90vh] w-full max-w-5xl flex-col rounded-lg border border-background-offset bg-background"
            style={{
              "box-shadow":
                "0 25px 50px -12px rgba(0, 0, 0, 0.6), 0 10px 20px -5px rgba(0, 0, 0, 0.4)",
            }}
          >
            <div class="flex items-center justify-between border-b border-background-offset px-5 py-3">
              <h2 class="text-sm font-semibold tracking-tight">
                Offline access
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={props.onClose}
                class="rounded p-1 text-foreground-muted hover:bg-background-offset"
              >
                <CloseIcon />
              </button>
            </div>

            <div class="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[1fr_22rem]">
              {/* Left: tiles + tree */}
              <div class="flex min-h-0 flex-col overflow-y-auto">
                <div class="grid grid-cols-1 gap-0 border-b border-background-offset sm:grid-cols-2">
                  <section
                    class="border-background-offset p-5 sm:border-r"
                    onMouseEnter={() => setSelection({ kind: "all" })}
                  >
                    <h3 class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                      <CloudDownloadIcon /> Download all lessons
                    </h3>
                    <p class="mt-2 text-sm text-foreground-muted">
                      Cache every lesson and every bundle so you can learn
                      offline. Runs in the background.
                    </p>
                    <p class="mt-2 font-mono text-xs text-foreground-muted">
                      {formatBytes(totalLessonBytes() + totalBundleBytes())}
                    </p>
                    <button
                      type="button"
                      onClick={onDownloadAll}
                      disabled={busy() !== null}
                      class="mt-3 w-full rounded-md border border-background-offset bg-background-offset px-3 py-2 text-xs font-medium text-accent-primary hover:bg-background disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Show when={busy() === "all"} fallback="Download all">
                        Downloading…
                      </Show>
                    </button>
                  </section>

                  <section class="p-5">
                    <h3 class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                      <MobileIcon /> Add to homescreen
                    </h3>
                    <p class="mt-2 text-sm text-foreground-muted">
                      Install week0.dev as a Progressive Web App for a one-tap
                      launcher icon.{" "}
                      <a
                        href="https://web.dev/progressive-web-apps/"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="underline underline-offset-4 text-accent-primary"
                      >
                        What's a PWA?
                      </a>
                    </p>
                    <Show
                      when={!isInstalled()}
                      fallback={
                        <p class="mt-3 text-xs text-foreground-muted">
                          Already installed.
                        </p>
                      }
                    >
                      <Show
                        when={canPrompt()}
                        fallback={
                          <Show
                            when={isIOSStandaloneCapable()}
                            fallback={
                              <p class="mt-3 text-xs text-foreground-muted">
                                Your browser will offer an install option when
                                it's ready.
                              </p>
                            }
                          >
                            <p class="mt-3 text-xs text-foreground-muted">
                              On iOS: tap Share, then{" "}
                              <span class="font-medium">
                                Add to Home Screen
                              </span>
                              .
                            </p>
                          </Show>
                        }
                      >
                        <button
                          type="button"
                          onClick={onInstall}
                          class="mt-3 w-full rounded-md border border-background-offset px-3 py-2 text-xs font-medium hover:bg-background-offset"
                        >
                          Install
                        </button>
                      </Show>
                    </Show>
                  </section>
                </div>

                <section class="min-h-0 flex-1 p-5">
                  <h3 class="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                    Units
                  </h3>
                  <div class="mt-2 flex flex-col">
                    <For each={units()}>
                      {(unit) => (
                        <UnitTreeRow
                          unit={unit}
                          locale={locale}
                          expanded={() => expandedUnits().has(unit.slug)}
                          onToggle={() => toggleUnit(unit.slug)}
                          onFocus={() =>
                            setSelection({ kind: "unit", unitSlug: unit.slug })
                          }
                          onDownload={() => onDownloadUnit(unit.slug)}
                          downloading={busy() === `unit:${unit.slug}`}
                          sizeBytes={unitBytes(unit.slug)}
                          chapterBytes={(c) => chapterBytes(unit.slug, c)}
                          lessonBytes={(c, l) => lessonBytes(unit.slug, c, l)}
                          chapterExpanded={(c) =>
                            expandedChapters().has(`${unit.slug}/${c}`)
                          }
                          onToggleChapter={(c) =>
                            toggleChapter(`${unit.slug}/${c}`)
                          }
                          onFocusChapter={(c) =>
                            setSelection({
                              kind: "chapter",
                              unitSlug: unit.slug,
                              chapterSlug: c,
                            })
                          }
                          onDownloadChapter={(c) =>
                            onDownloadChapter(unit.slug, c)
                          }
                          chapterDownloading={(c) =>
                            busy() === `chapter:${unit.slug}/${c}`
                          }
                          onFocusLesson={(c, l, lessonId) =>
                            setSelection({
                              kind: "lesson",
                              unitSlug: unit.slug,
                              chapterSlug: c,
                              lessonSlug: l,
                              lessonId,
                            })
                          }
                          onDownloadLesson={(lesson) =>
                            onDownloadLesson(lesson)
                          }
                          lessonDownloading={(id) => busy() === `lesson:${id}`}
                          busyAny={busy() !== null}
                        />
                      )}
                    </For>
                    <Show when={units().length === 0}>
                      <p class="py-2 text-xs text-foreground-muted">
                        No units in the content tree.
                      </p>
                    </Show>
                  </div>
                </section>
              </div>

              {/* Right: DependenciesPanel */}
              <aside class="min-h-0 overflow-y-auto border-background-offset bg-background-offset/50 p-5 md:border-l">
                <DependenciesPanel
                  bundles={selectedBundles()}
                  manifest={bundleManifest()}
                  selection={selection()}
                />
              </aside>
            </div>

            <Show when={progressLabel() !== null}>
              <div class="border-t border-background-offset px-5 py-2">
                <div class="flex items-center justify-between text-xs text-foreground-muted">
                  <span>{progressLabel()}</span>
                  <Show when={progress().total > 0}>
                    <span class="font-mono">
                      {progress().done} / {progress().total}
                    </span>
                  </Show>
                </div>
                <div class="mt-1 h-1 w-full overflow-hidden rounded-full bg-background-offset">
                  <div
                    class="h-full bg-accent-primary transition-all"
                    style={{
                      width:
                        progress().total > 0
                          ? `${Math.min(
                              100,
                              (progress().done / progress().total) * 100,
                            )}%`
                          : "40%",
                    }}
                  />
                </div>
              </div>
            </Show>
          </div>
        </div>
      </Portal>
    </Show>
  );
}

// --------------------------------------------------------------------
// Tree rows
// --------------------------------------------------------------------

type OfflineRowProps = {
  depth: 0 | 1 | 2;
  label: string;
  sizeBytes: number;
  status: TriState;
  expanded?: () => boolean;
  onToggle?: () => void;
  onDownload: () => void;
  onFocus: () => void;
  downloading: boolean;
  disabled?: boolean;
};

function statusGlyph(state: TriState): string {
  if (state === "full") return "✓";
  if (state === "partial") return "◐";
  return "○";
}

function OfflineRow(props: OfflineRowProps) {
  return (
    <div
      class="group flex items-center gap-2 py-1.5 text-sm hover:bg-background-offset"
      style={{ "padding-left": `${props.depth * 16 + 8}px` }}
      onMouseEnter={props.onFocus}
      onFocusIn={props.onFocus}
    >
      <Show
        when={props.depth < 2 && props.onToggle}
        fallback={<span class="w-4 shrink-0" aria-hidden="true" />}
      >
        <button
          type="button"
          onClick={props.onToggle}
          class="w-4 shrink-0 text-foreground-muted hover:text-foreground"
          aria-label={props.expanded?.() ? "Collapse" : "Expand"}
        >
          {props.expanded?.() ? "▼" : "▶"}
        </button>
      </Show>
      <span
        class="w-4 shrink-0 text-center font-mono"
        aria-hidden="true"
        classList={{
          "text-diagnostic-success": props.status === "full",
          "text-foreground-muted": props.status === "partial",
          "text-foreground-subtle": props.status === "none",
        }}
      >
        {statusGlyph(props.status)}
      </span>
      <span class="min-w-0 flex-1 truncate">{props.label}</span>
      <span class="shrink-0 font-mono text-xs text-foreground-subtle">
        {formatBytes(props.sizeBytes)}
      </span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          props.onDownload();
        }}
        disabled={
          props.disabled || props.status === "full" || props.downloading
        }
        class="shrink-0 rounded border border-background-offset px-2 py-0.5 text-xs hover:bg-background disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Show
          when={props.downloading}
          fallback={props.status === "full" ? "Cached" : "Download"}
        >
          …
        </Show>
      </button>
    </div>
  );
}

function UnitTreeRow(props: {
  unit: IndexedUnit;
  locale: () => string;
  expanded: () => boolean;
  onToggle: () => void;
  onFocus: () => void;
  onDownload: () => void;
  downloading: boolean;
  sizeBytes: number;
  chapterBytes: (chapterSlug: string) => number;
  lessonBytes: (chapterSlug: string, lessonSlug: string) => number;
  chapterExpanded: (chapterSlug: string) => boolean;
  onToggleChapter: (chapterSlug: string) => void;
  onFocusChapter: (chapterSlug: string) => void;
  onDownloadChapter: (chapterSlug: string) => void;
  chapterDownloading: (chapterSlug: string) => boolean;
  onFocusLesson: (
    chapterSlug: string,
    lessonSlug: string,
    lessonId: string,
  ) => void;
  onDownloadLesson: (lesson: IndexedLesson) => void;
  lessonDownloading: (lessonId: string) => boolean;
  busyAny: boolean;
}) {
  const status = createUnitStatus(() => props.unit.slug, props.locale);
  return (
    <>
      <OfflineRow
        depth={0}
        label={props.unit.title}
        sizeBytes={props.sizeBytes}
        status={status()}
        expanded={props.expanded}
        onToggle={props.onToggle}
        onFocus={props.onFocus}
        onDownload={props.onDownload}
        downloading={props.downloading}
        disabled={props.busyAny}
      />
      <Show when={props.expanded()}>
        <For each={props.unit.chapters}>
          {(chapter) => (
            <ChapterTreeRow
              unitSlug={props.unit.slug}
              chapter={chapter}
              locale={props.locale}
              sizeBytes={props.chapterBytes(chapter.slug)}
              expanded={() => props.chapterExpanded(chapter.slug)}
              onToggle={() => props.onToggleChapter(chapter.slug)}
              onFocus={() => props.onFocusChapter(chapter.slug)}
              onDownload={() => props.onDownloadChapter(chapter.slug)}
              downloading={props.chapterDownloading(chapter.slug)}
              lessonBytes={(l) => props.lessonBytes(chapter.slug, l)}
              onFocusLesson={(l, id) =>
                props.onFocusLesson(chapter.slug, l, id)
              }
              onDownloadLesson={props.onDownloadLesson}
              lessonDownloading={props.lessonDownloading}
              busyAny={props.busyAny}
            />
          )}
        </For>
      </Show>
    </>
  );
}

function ChapterTreeRow(props: {
  unitSlug: string;
  chapter: IndexedChapter;
  locale: () => string;
  sizeBytes: number;
  expanded: () => boolean;
  onToggle: () => void;
  onFocus: () => void;
  onDownload: () => void;
  downloading: boolean;
  lessonBytes: (lessonSlug: string) => number;
  onFocusLesson: (lessonSlug: string, lessonId: string) => void;
  onDownloadLesson: (lesson: IndexedLesson) => void;
  lessonDownloading: (lessonId: string) => boolean;
  busyAny: boolean;
}) {
  const status = createChapterStatus(
    () => props.unitSlug,
    () => props.chapter.slug,
    props.locale,
  );
  return (
    <>
      <OfflineRow
        depth={1}
        label={props.chapter.title}
        sizeBytes={props.sizeBytes}
        status={status()}
        expanded={props.expanded}
        onToggle={props.onToggle}
        onFocus={props.onFocus}
        onDownload={props.onDownload}
        downloading={props.downloading}
        disabled={props.busyAny}
      />
      <Show when={props.expanded()}>
        <For each={props.chapter.lessons}>
          {(lesson) => (
            <LessonTreeRow
              lesson={lesson}
              locale={props.locale}
              sizeBytes={props.lessonBytes(lesson.slug)}
              onFocus={() => props.onFocusLesson(lesson.slug, lesson.id)}
              onDownload={() => props.onDownloadLesson(lesson)}
              downloading={props.lessonDownloading(lesson.id)}
              busyAny={props.busyAny}
            />
          )}
        </For>
      </Show>
    </>
  );
}

function LessonTreeRow(props: {
  lesson: IndexedLesson;
  locale: () => string;
  sizeBytes: number;
  onFocus: () => void;
  onDownload: () => void;
  downloading: boolean;
  busyAny: boolean;
}) {
  const status = createLessonStatus(() => props.lesson.id, props.locale);
  return (
    <OfflineRow
      depth={2}
      label={props.lesson.title}
      sizeBytes={props.sizeBytes}
      status={status()}
      onFocus={props.onFocus}
      onDownload={props.onDownload}
      downloading={props.downloading}
      disabled={props.busyAny}
    />
  );
}

// --------------------------------------------------------------------
// DependenciesPanel
// --------------------------------------------------------------------

function selectionLabel(sel: Selection): string {
  switch (sel.kind) {
    case "all":
      return "all lessons";
    case "unit":
      return `unit ${sel.unitSlug}`;
    case "chapter":
      return `${sel.unitSlug} / ${sel.chapterSlug}`;
    case "lesson":
      return `${sel.unitSlug} / ${sel.chapterSlug} / ${sel.lessonSlug}`;
  }
}

function DependenciesPanel(props: {
  bundles: readonly BundleKind[];
  manifest: ManifestResponse;
  selection: Selection;
}) {
  const sizes = () => props.manifest.sizes ?? {};
  return (
    <div class="flex h-full flex-col gap-3">
      <div>
        <h3 class="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
          Dependencies
        </h3>
        <p class="mt-1 text-xs text-foreground-subtle">
          Selected: {selectionLabel(props.selection)}
        </p>
      </div>

      <Show
        when={props.bundles.length > 0}
        fallback={
          <p class="text-sm text-foreground-muted">
            This selection has no bundle dependencies - reading, quiz, and wire
            lessons render entirely from the body chunk.
          </p>
        }
      >
        <ul class="flex flex-col divide-y divide-background-offset">
          <For each={props.bundles}>
            {(kind) => <BundleRow kind={kind} sizeBytes={sizes()[kind] ?? 0} />}
          </For>
        </ul>

        <div class="mt-2 flex flex-col gap-1 text-xs text-foreground-muted">
          <div class="flex items-center gap-2">
            <StatusDot state="present" />
            <span>already downloaded</span>
          </div>
          <div class="flex items-center gap-2">
            <StatusDot state="missing" />
            <span>will be downloaded</span>
          </div>
        </div>

        <p class="mt-2 text-xs text-foreground-subtle">
          Downloading pulls these into IndexedDB; the lesson works offline
          immediately after.
        </p>
      </Show>
    </div>
  );
}

function BundleRow(props: { kind: BundleKind; sizeBytes: number }) {
  const status = createBundleStatus(() => props.kind);
  const meta = BUNDLE_METADATA[props.kind];
  return (
    <li class="flex items-start gap-3 py-2">
      <span class="mt-1.5 shrink-0">
        <StatusDot state={status()} />
      </span>
      <div class="min-w-0 flex-1">
        <div class="truncate text-sm font-semibold">{meta.humanName}</div>
        <div class="text-xs text-foreground-muted">{meta.humanDescription}</div>
      </div>
      <span class="shrink-0 font-mono text-xs text-foreground-subtle">
        {formatBytes(props.sizeBytes)}
      </span>
    </li>
  );
}

function StatusDot(props: { state: "missing" | "present" }) {
  return (
    <span
      aria-hidden="true"
      class="inline-block h-2 w-2 rounded-full"
      classList={{
        "bg-diagnostic-success": props.state === "present",
        "bg-foreground-subtle": props.state === "missing",
      }}
      style={{
        "box-shadow":
          props.state === "present"
            ? "0 0 0 2px rgba(0, 200, 83, 0.15)"
            : "none",
      }}
    />
  );
}
