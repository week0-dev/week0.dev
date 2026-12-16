import { createFileRoute } from "@tanstack/solid-router";
import {
  createEffect,
  createSignal,
  For,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
  type Component,
  type JSX,
} from "solid-js";
import { useSession } from "@week0/db";
import {
  EventDispatcher,
  encodeBundle,
  encodeEvents,
  hashBundle,
  cropEvents,
  insertAutoPause,
  insertHighlight,
  insertHighlightClear,
  type ReplayEvent,
} from "@week0/events";
import {
  CodeRunner,
  CodeRunnerProvider,
} from "@week0/editor/variants/code-runner";
import { Wire } from "@week0/editor/variants/wire";
import type { Camera } from "@week0/hardware";
import {
  LessonArticlePane,
  ReadingLesson,
  ReplayTimeline,
  type ReplayController,
} from "@week0/editor";
import { TopBar } from "~/components/TopBar/TopBar";
import {
  content,
  type IndexedChapter,
  type IndexedLesson,
  type IndexedUnit,
} from "@week0/content";
import { resolveStarter, type ResolvedStarter } from "~/lib/starters";
import { createCodeRunnerWorker } from "~/workers/create-code-runner-worker";
import {
  registerAllThemes as registerThemes,
  resolvePaletteId,
} from "@week0/themes";
import { useTabSize, useTheme } from "@week0/db";
import { getLocale } from "~/paraglide/runtime";
import { uploadRecordingAsset } from "~/server/recordings";
// ts-ebml pulls in a Node-flavored transitive graph (`buffer`,
// `events`, `int64-buffer`, `ebml`, `matroska-schema`) that we don't
// want in the Workers SSR bundle. It's only called from the recorder's
// `stop()` client-side, so we `await import` at the use site.
import { chooseRecorderCodec, type RecorderCodec } from "@week0/replay";

export const Route = createFileRoute("/dev/record")({
  component: RecordPage,
});

type Stage =
  | { kind: "setup" }
  | { kind: "capture"; session: RecorderSession }
  | {
      kind: "edit";
      session: RecorderSession;
      events: ReplayEvent[];
      audio: AudioRecording | null;
    }
  | { kind: "published"; id: string; session: RecorderSession };

type RecorderSession =
  | {
      kind: "code";
      starter: ResolvedStarter;
      lessonId?: string;
      lessonTitle?: string;
      /** MDX article body — rendered in Capture so the author can read along
       * while recording. Undefined when the author records against a starter
       * without picking a lesson. */
      lessonBody?: Component;
    }
  | {
      kind: "reading";
      lessonId: string;
      lessonTitle: string;
      lessonBody: Component;
    }
  | {
      kind: "wire";
      /** Resolved from `lesson.starter`, or synthesized with a blank
       * `hardware.json` seed for wire lessons that share via `project:`. */
      starter: ResolvedStarter;
      lessonId: string;
      lessonTitle: string;
      lessonBody: Component;
    };

function RecordPage() {
  const session = useSession();
  const [stage, setStage] = createSignal<Stage>({ kind: "setup" });

  return (
    <div class="grid h-dvh grid-rows-[auto_1fr]">
      <TopBar />
      <Show
        when={session()?.isAdmin}
        fallback={
          <div class="flex items-center justify-center p-10 text-sm text-foreground-muted">
            Admins only.
          </div>
        }
      >
        <main class="min-h-0 overflow-auto">
          <Switch>
            <Match when={stage().kind === "setup"}>
              <SetupStage
                onContinue={(s) => setStage({ kind: "capture", session: s })}
              />
            </Match>
            <Match when={stage().kind === "capture"}>
              {(_) => {
                const s = stage() as Extract<Stage, { kind: "capture" }>;
                const onFinished = (
                  events: ReplayEvent[],
                  audio: AudioRecording | null,
                ) =>
                  setStage({
                    kind: "edit",
                    session: s.session,
                    events,
                    audio,
                  });
                const onBack = () => setStage({ kind: "setup" });
                if (s.session.kind === "reading") {
                  return (
                    <CaptureReadingStage
                      session={s.session}
                      onFinished={onFinished}
                      onBack={onBack}
                    />
                  );
                }
                if (s.session.kind === "wire") {
                  return (
                    <CaptureWireStage
                      session={s.session}
                      onFinished={onFinished}
                      onBack={onBack}
                    />
                  );
                }
                return (
                  <CaptureStage
                    session={s.session}
                    onFinished={onFinished}
                    onBack={onBack}
                  />
                );
              }}
            </Match>
            <Match when={stage().kind === "edit"}>
              {(_) => {
                const s = stage() as Extract<Stage, { kind: "edit" }>;
                return (
                  <EditStage
                    initialEvents={s.events}
                    audio={s.audio}
                    session={s.session}
                    onPublished={(id) =>
                      setStage({ kind: "published", id, session: s.session })
                    }
                    onBack={() => setStage({ kind: "setup" })}
                  />
                );
              }}
            </Match>
            <Match when={stage().kind === "published"}>
              {(_) => {
                const s = stage() as Extract<Stage, { kind: "published" }>;
                return <PublishedStage id={s.id} session={s.session} />;
              }}
            </Match>
          </Switch>
        </main>
      </Show>
    </div>
  );
}

/* ------------------------------ Stage 1 ------------------------------ */

type LessonEntry = {
  kind: "code" | "reading" | "wire";
  lessonId: string;
  lessonTitle: string;
  unitTitle: string;
  chapterTitle: string;
  unitSlug: string;
  chapterSlug: string;
  lessonSlug: string;
  /** Group key for `<optgroup>` so the picker clusters by chapter without
   * nesting (HTML doesn't allow nested optgroups). */
  groupLabel: string;
  /** Code / wire modes only: the starter id declared in lesson meta. */
  starterId?: string;
  Body: Component;
};

type Mode = "code" | "reading" | "wire";

function SetupStage(props: { onContinue: (s: RecorderSession) => void }) {
  const locale = getLocale();
  const index = content.index.get(locale);
  const lessons = (): LessonEntry[] => {
    const out: LessonEntry[] = [];
    // Explicit type parameters because iterLessons' nested
    // `L extends LessonLike, C extends ChapterLike<L>` constraints
    // can't infer `L` back from `ContentIndex` through the readonly
    // array chain — TS picks the bare-minimum LessonLike instead.
    for (const { unit, chapter, lesson } of content.iterLessons<
      IndexedLesson,
      IndexedChapter,
      IndexedUnit
    >(index)) {
      // Quizzes aren't recordable — the student-facing UI is interactive,
      // not a timeline the author narrates.
      if (lesson.kind === "quiz") continue;
      // Wave 6: lesson bodies are loaded lazily through
      // `content.loadLessonBody` when the user picks a lesson —
      // keep a stub on the entry for consumers that still read it.
      const base = {
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        unitTitle: unit.title,
        chapterTitle: chapter.title,
        groupLabel: `${unit.title} · ${chapter.title}`,
        unitSlug: unit.slug,
        chapterSlug: chapter.slug,
        lessonSlug: lesson.slug,
        Body: (() => null) as Component,
      };
      if (lesson.kind === "reading") {
        out.push({ ...base, kind: "reading" });
      } else if (lesson.kind === "wire") {
        out.push({
          ...base,
          kind: "wire",
          starterId:
            "starter" in lesson && typeof lesson.starter === "string"
              ? lesson.starter
              : undefined,
        });
      } else {
        // code, sim, simulate — all share the code-recording surface.
        out.push({
          ...base,
          kind: "code",
          starterId:
            "starter" in lesson && typeof lesson.starter === "string"
              ? lesson.starter
              : undefined,
        });
      }
    }
    return out;
  };

  const [mode, setMode] = createSignal<Mode>("code");
  const [lessonChoice, setLessonChoice] = createSignal<string>("");

  const chosenLesson = (): LessonEntry | undefined =>
    lessons().find((l) => l.lessonId === lessonChoice());

  const [resolvedStarter, setResolvedStarter] =
    createSignal<ResolvedStarter | null>(null);
  createEffect(() => {
    const l = chosenLesson();
    if (!l || !l.starterId) {
      setResolvedStarter(null);
      return;
    }
    let cancelled = false;
    void resolveStarter(l.starterId)
      .then((r) => {
        if (!cancelled) setResolvedStarter(r);
      })
      .catch(() => {
        if (!cancelled) setResolvedStarter(null);
      });
    onCleanup(() => {
      cancelled = true;
    });
  });
  const chosenStarter = () => resolvedStarter();

  const codeLessonList = () => lessons().filter((l) => l.kind === "code");
  const readingLessonList = () => lessons().filter((l) => l.kind === "reading");
  const wireLessonList = () => lessons().filter((l) => l.kind === "wire");

  // Group a lesson list into chapter buckets for <optgroup>. Preserves the
  // iteration order from `iterLessons`, which already sorts unit → chapter →
  // lesson.
  const grouped = (list: LessonEntry[]) => {
    const groups: { label: string; lessons: LessonEntry[] }[] = [];
    for (const l of list) {
      const last = groups[groups.length - 1];
      if (last && last.label === l.groupLabel) last.lessons.push(l);
      else groups.push({ label: l.groupLabel, lessons: [l] });
    }
    return groups;
  };

  // Hash routing: `/dev/record#<lessonId>` preselects a lesson and
  // flips the mode to match its kind. Keeps the hash in sync as the
  // author tweaks the picker so the URL in the bar is always a
  // shareable link to the current selection.
  //
  // Read synchronously during component init (not in onMount) so the
  // sync-back effect below starts from the correct state and doesn't
  // clobber the hash on first paint.
  if (typeof window !== "undefined") {
    const initialHash = window.location.hash.slice(1);
    if (initialHash) {
      const match = lessons().find((l) => l.lessonId === initialHash);
      if (match) {
        setMode(match.kind);
        setLessonChoice(match.lessonId);
      }
    }
  }

  createEffect(() => {
    if (typeof window === "undefined") return;
    const id = lessonChoice();
    const current = window.location.hash.slice(1);
    if (current === id) return;
    const url =
      window.location.pathname + window.location.search + (id ? `#${id}` : "");
    history.replaceState(null, "", url);
  });

  const canContinue = () => {
    const l = chosenLesson();
    if (!l) return false;
    if (mode() === "reading") return l.kind === "reading";
    if (mode() === "wire") return l.kind === "wire" && chosenStarter() !== null;
    return l.kind === "code" && chosenStarter() !== null;
  };

  const onContinue = async () => {
    const l = chosenLesson();
    if (!l) return;
    let Body: Component | undefined;
    try {
      Body = await content.loadLessonBody(
        l.unitSlug,
        l.chapterSlug,
        l.lessonSlug,
        locale,
      );
    } catch {
      Body = (() => null) as Component;
    }
    if (mode() === "reading") {
      if (l.kind !== "reading") return;
      props.onContinue({
        kind: "reading",
        lessonId: l.lessonId,
        lessonTitle: l.lessonTitle,
        lessonBody: Body,
      });
      return;
    }
    if (mode() === "wire") {
      if (l.kind !== "wire") return;
      const resolved = chosenStarter();
      if (!resolved) return;
      props.onContinue({
        kind: "wire",
        starter: resolved,
        lessonId: l.lessonId,
        lessonTitle: l.lessonTitle,
        lessonBody: Body,
      });
      return;
    }
    if (l.kind !== "code") return;
    const resolved = chosenStarter();
    if (!resolved) return;
    props.onContinue({
      kind: "code",
      starter: resolved,
      lessonId: l.lessonId,
      lessonTitle: l.lessonTitle,
      lessonBody: Body,
    });
  };

  const renderGroupedOptions = (list: LessonEntry[]) => (
    <For each={grouped(list)}>
      {(group) => (
        <optgroup label={group.label}>
          <For each={group.lessons}>
            {(l) => <option value={l.lessonId}>{l.lessonTitle}</option>}
          </For>
        </optgroup>
      )}
    </For>
  );

  return (
    <div class="mx-auto max-w-2xl px-6 py-10">
      <h1 class="text-xl font-semibold tracking-tight">Record a lesson</h1>
      <p class="mt-1 text-sm text-foreground-muted">
        Choose what kind of lesson you're recording.
      </p>

      <div class="mt-6 space-y-5">
        <div class="flex gap-2 text-xs">
          <For
            each={
              [
                ["code", "Code / sim"],
                ["reading", "Reading"],
                ["wire", "Wire"],
              ] as const
            }
          >
            {([m, label]) => (
              <button
                type="button"
                onClick={() => {
                  setMode(m);
                  setLessonChoice("");
                }}
                classList={{
                  "rounded border px-3 py-1.5": true,
                  "border-primary bg-interactive-active font-medium":
                    mode() === m,
                  "border-background-offset hover:bg-background-offset":
                    mode() !== m,
                }}
              >
                {label}
              </button>
            )}
          </For>
        </div>

        <Show when={mode() === "code"}>
          <label class="block text-sm">
            <span class="mb-1 block font-medium">Lesson</span>
            <select
              class="w-full rounded border border-background-offset bg-background px-2 py-1 text-sm"
              value={lessonChoice()}
              onChange={(e) => setLessonChoice(e.currentTarget.value)}
            >
              <option value="">— pick one —</option>
              {renderGroupedOptions(codeLessonList())}
            </select>
          </label>
        </Show>

        <Show when={mode() === "reading"}>
          <label class="block text-sm">
            <span class="mb-1 block font-medium">Reading lesson</span>
            <select
              class="w-full rounded border border-background-offset bg-background px-2 py-1 text-sm"
              value={lessonChoice()}
              onChange={(e) => setLessonChoice(e.currentTarget.value)}
            >
              <option value="">— pick one —</option>
              {renderGroupedOptions(readingLessonList())}
            </select>
          </label>
        </Show>

        <Show when={mode() === "wire"}>
          <label class="block text-sm">
            <span class="mb-1 block font-medium">Wire lesson</span>
            <select
              class="w-full rounded border border-background-offset bg-background px-2 py-1 text-sm"
              value={lessonChoice()}
              onChange={(e) => setLessonChoice(e.currentTarget.value)}
            >
              <option value="">— pick one —</option>
              {renderGroupedOptions(wireLessonList())}
            </select>
          </label>
        </Show>

        <div class="flex gap-2 pt-2">
          <button
            type="button"
            disabled={!canContinue()}
            onClick={() => void onContinue()}
            class="rounded bg-primary px-3 py-1.5 text-xs font-medium text-background disabled:opacity-50"
          >
            Continue →
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Stage 2 ------------------------------ */

function CaptureStage(props: {
  session: Extract<RecorderSession, { kind: "code" }>;
  onFinished: (events: ReplayEvent[], audio: AudioRecording | null) => void;
  onBack: () => void;
}) {
  const { effectiveTheme, favoriteLight, favoriteDark } = useTheme();
  const monacoThemeName = () =>
    resolvePaletteId({
      favoriteLight: favoriteLight(),
      favoriteDark: favoriteDark(),
      effectiveKind: effectiveTheme(),
    });
  const tabSize = useTabSize();

  const dispatcher = new EventDispatcher();
  const [recording, setRecording] = createSignal(false);
  const [elapsedMs, setElapsedMs] = createSignal(0);
  const [micError, setMicError] = createSignal<string | null>(null);

  let rig: RecorderRig | null = null;
  let elapsedTimer: ReturnType<typeof setInterval> | null = null;

  const starter = props.session.starter;

  // Pre-initialize the dispatcher with a paused state so no live events
  // land in the buffer before Start.
  dispatcher.pause();

  const onStart = async () => {
    try {
      rig = await startAudioRig(dispatcher);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : String(err));
      return;
    }
    setElapsedMs(0);
    elapsedTimer = setInterval(() => setElapsedMs(dispatcher.now()), 100);
    dispatcher.resume();
    dispatcher.emit({
      t: 0,
      type: "init",
      files: starter.files,
      activeFile: starter.activeFile,
    });
    setRecording(true);
  };

  const onStop = async () => {
    setRecording(false);
    if (elapsedTimer) clearInterval(elapsedTimer);
    elapsedTimer = null;
    dispatcher.pause();
    const audio = (await rig?.stop()) ?? null;
    rig = null;
    const events = dispatcher.snapshot().slice();
    props.onFinished(events, audio);
  };

  onCleanup(() => {
    if (elapsedTimer) clearInterval(elapsedTimer);
    rig?.abort();
  });

  return (
    <div class="grid h-full grid-rows-[auto_1fr]">
      <div class="flex items-center gap-4 border-b border-background-offset px-4 py-2 text-xs">
        <button
          type="button"
          onClick={props.onBack}
          disabled={recording()}
          class="text-foreground-muted hover:text-foreground disabled:opacity-50"
        >
          ← Back
        </button>
        <span class="font-mono tabular-nums">
          {(elapsedMs() / 1000).toFixed(1)}s
        </span>
        <Show when={micError()}>
          <span class="text-diagnostic-error">Mic error: {micError()}</span>
        </Show>
        <div class="ml-auto flex items-center gap-2">
          <Show
            when={recording()}
            fallback={
              <button
                type="button"
                onClick={onStart}
                class="rounded bg-red-500 px-3 py-1 text-xs font-medium text-white"
              >
                ● Start recording
              </button>
            }
          >
            <button
              type="button"
              onClick={onStop}
              class="rounded bg-background-offset px-3 py-1 text-xs font-medium"
            >
              ■ Stop
            </button>
          </Show>
        </div>
      </div>

      <div class="min-h-0">
        <CodeRunnerProvider
          starter={{ files: starter.files, activeFile: starter.activeFile }}
          createWorker={createCodeRunnerWorker}
        >
          <CodeRunner
            monacoTheme={monacoThemeName}
            tabSize={tabSize}
            registerThemes={registerThemes}
            dispatcher={dispatcher}
            articleSlot={
              props.session.lessonBody
                ? () => <LessonArticlePane Body={props.session.lessonBody!} />
                : undefined
            }
            toolbarLeft={() => (
              <span class="truncate text-sm font-semibold">
                {props.session.lessonTitle ?? starter.title}
              </span>
            )}
          />
        </CodeRunnerProvider>
      </div>
    </div>
  );
}

/* ----------------------- Stage 2 (reading variant) ----------------------- */

function CaptureReadingStage(props: {
  session: Extract<RecorderSession, { kind: "reading" }>;
  onFinished: (events: ReplayEvent[], audio: AudioRecording | null) => void;
  onBack: () => void;
}) {
  const dispatcher = new EventDispatcher();
  const [recording, setRecording] = createSignal(false);
  const [elapsedMs, setElapsedMs] = createSignal(0);
  const [micError, setMicError] = createSignal<string | null>(null);
  const [lastEmit, setLastEmit] = createSignal<string>("");

  let rig: RecorderRig | null = null;
  let elapsedTimer: ReturnType<typeof setInterval> | null = null;
  let articleRef: HTMLDivElement | undefined;

  dispatcher.pause();

  const now = () => dispatcher.now();

  const onStart = async () => {
    try {
      rig = await startAudioRig(dispatcher);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : String(err));
      return;
    }
    setElapsedMs(0);
    elapsedTimer = setInterval(() => setElapsedMs(dispatcher.now()), 100);
    dispatcher.resume();
    dispatcher.emit({ t: 0, type: "init", files: {}, activeFile: "" });
    setRecording(true);
  };

  const onStop = async () => {
    setRecording(false);
    if (elapsedTimer) clearInterval(elapsedTimer);
    elapsedTimer = null;
    dispatcher.pause();
    const audio = (await rig?.stop()) ?? null;
    rig = null;
    const events = dispatcher.snapshot().slice();
    props.onFinished(events, audio);
  };

  // Click-to-emit: walk up from the clicked element looking for the nearest
  // [data-mdx-id] ancestor and emit a highlight event for it.
  const onArticleClick = (e: MouseEvent) => {
    if (!recording()) return;
    let node: HTMLElement | null = e.target as HTMLElement | null;
    while (node && node !== articleRef) {
      const hid = node.dataset?.mdxId;
      if (hid) {
        e.preventDefault();
        const target = `mdx:${hid}`;
        dispatcher.emit({ t: now(), type: "highlight", target });
        setLastEmit(`highlight ${target} @ ${(now() / 1000).toFixed(1)}s`);
        return;
      }
      node = node.parentElement;
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!recording()) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (e.key === "Escape") {
      e.preventDefault();
      dispatcher.emit({ t: now(), type: "highlight-clear" });
      setLastEmit(`highlight-clear @ ${(now() / 1000).toFixed(1)}s`);
    } else if (e.code === "Space") {
      e.preventDefault();
      dispatcher.emit({
        t: now(),
        type: "auto-pause",
        resumeOn: "button",
      });
      setLastEmit(`auto-pause @ ${(now() / 1000).toFixed(1)}s`);
    }
  };

  onMount(() => {
    window.addEventListener("keydown", onKeyDown);
  });
  onCleanup(() => {
    window.removeEventListener("keydown", onKeyDown);
    if (elapsedTimer) clearInterval(elapsedTimer);
    rig?.abort();
  });

  return (
    <div class="grid h-full grid-rows-[auto_1fr]">
      <div class="flex items-center gap-4 border-b border-background-offset px-4 py-2 text-xs">
        <button
          type="button"
          onClick={props.onBack}
          disabled={recording()}
          class="text-foreground-muted hover:text-foreground disabled:opacity-50"
        >
          ← Back
        </button>
        <span class="truncate font-semibold">{props.session.lessonTitle}</span>
        <span class="font-mono tabular-nums">
          {(elapsedMs() / 1000).toFixed(1)}s
        </span>
        <span class="truncate text-foreground-muted">
          Click any highlightable span · Esc = clear · Space = auto-pause
        </span>
        <span class="truncate font-mono text-primary">{lastEmit()}</span>
        <Show when={micError()}>
          <span class="text-diagnostic-error">Mic error: {micError()}</span>
        </Show>
        <div class="ml-auto flex items-center gap-2">
          <Show
            when={recording()}
            fallback={
              <button
                type="button"
                onClick={onStart}
                class="rounded bg-red-500 px-3 py-1 text-xs font-medium text-white"
              >
                ● Start recording
              </button>
            }
          >
            <button
              type="button"
              onClick={onStop}
              class="rounded bg-background-offset px-3 py-1 text-xs font-medium"
            >
              ■ Stop
            </button>
          </Show>
        </div>
      </div>

      <div
        ref={(el) => (articleRef = el)}
        onClick={onArticleClick}
        class="min-h-0 overflow-auto"
      >
        <style>{`
          [data-mdx-id]:hover {
            outline: 2px dashed rgb(237 28 36 / 0.5);
            cursor: pointer;
          }
        `}</style>
        <LessonArticlePane Body={props.session.lessonBody} />
      </div>
    </div>
  );
}

/* ------------------------ Stage 2 (wire variant) ------------------------ */

/**
 * Wire-lesson capture: audio + article highlights + circuit snapshots +
 * camera. Every user-initiated circuit edit emits one `wire:set-circuit`
 * event (full serialized circuit — no delta ops, no auto-routing on
 * replay); every pan/zoom emits a `wire:set-view` event carrying a
 * world-space viewBox rect. Camera events are debounced so a smooth pan
 * doesn't dump 60 events/second.
 */
function CaptureWireStage(props: {
  session: Extract<RecorderSession, { kind: "wire" }>;
  onFinished: (events: ReplayEvent[], audio: AudioRecording | null) => void;
  onBack: () => void;
}) {
  const dispatcher = new EventDispatcher();
  const [recording, setRecording] = createSignal(false);
  const [elapsedMs, setElapsedMs] = createSignal(0);
  const [micError, setMicError] = createSignal<string | null>(null);
  const [lastEmit, setLastEmit] = createSignal<string>("");

  let rig: RecorderRig | null = null;
  let elapsedTimer: ReturnType<typeof setInterval> | null = null;
  let articleRef: HTMLDivElement | undefined;

  dispatcher.pause();

  const now = () => dispatcher.now();
  const starter = props.session.starter;

  // Camera events can fire at ~60 Hz during a smooth pan. Debounce to
  // the trailing edge over a 200 ms window — the author's eye can't
  // distinguish sub-200ms camera moves on playback and we save ~98%
  // of events during a continuous pan gesture.
  const CAMERA_DEBOUNCE_MS = 200;
  let cameraDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingCamera: Camera | null = null;
  const flushCamera = (view: Camera) => {
    if (!recording()) return;
    pendingCamera = view;
    if (cameraDebounceTimer) clearTimeout(cameraDebounceTimer);
    cameraDebounceTimer = setTimeout(() => {
      cameraDebounceTimer = null;
      const v = pendingCamera;
      pendingCamera = null;
      if (!v || !recording()) return;
      dispatcher.emit({ t: now(), type: "wire:set-view", view: v });
    }, CAMERA_DEBOUNCE_MS);
  };

  const onStart = async () => {
    try {
      rig = await startAudioRig(dispatcher);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : String(err));
      return;
    }
    setElapsedMs(0);
    elapsedTimer = setInterval(() => setElapsedMs(dispatcher.now()), 100);
    dispatcher.resume();
    dispatcher.emit({
      t: 0,
      type: "init",
      files: starter.files,
      activeFile: starter.activeFile,
    });
    setRecording(true);
  };

  const onStop = async () => {
    // Flush any pending camera emit before stopping so the final view
    // the author left on screen is captured.
    if (cameraDebounceTimer) {
      clearTimeout(cameraDebounceTimer);
      cameraDebounceTimer = null;
      if (pendingCamera) {
        dispatcher.emit({
          t: now(),
          type: "wire:set-view",
          view: pendingCamera,
        });
        pendingCamera = null;
      }
    }
    setRecording(false);
    if (elapsedTimer) clearInterval(elapsedTimer);
    elapsedTimer = null;
    dispatcher.pause();
    const audio = (await rig?.stop()) ?? null;
    rig = null;
    const events = dispatcher.snapshot().slice();
    props.onFinished(events, audio);
  };

  const onArticleClick = (e: MouseEvent) => {
    if (!recording()) return;
    let node: HTMLElement | null = e.target as HTMLElement | null;
    while (node && node !== articleRef) {
      const hid = node.dataset?.mdxId;
      if (hid) {
        e.preventDefault();
        const target = `mdx:${hid}`;
        dispatcher.emit({ t: now(), type: "highlight", target });
        setLastEmit(`highlight ${target} @ ${(now() / 1000).toFixed(1)}s`);
        return;
      }
      node = node.parentElement;
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!recording()) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (e.key === "Escape") {
      e.preventDefault();
      dispatcher.emit({ t: now(), type: "highlight-clear" });
      setLastEmit(`highlight-clear @ ${(now() / 1000).toFixed(1)}s`);
    } else if (e.code === "Space") {
      e.preventDefault();
      dispatcher.emit({
        t: now(),
        type: "auto-pause",
        resumeOn: "button",
      });
      setLastEmit(`auto-pause @ ${(now() / 1000).toFixed(1)}s`);
    }
  };

  onMount(() => {
    window.addEventListener("keydown", onKeyDown);
  });
  onCleanup(() => {
    window.removeEventListener("keydown", onKeyDown);
    if (elapsedTimer) clearInterval(elapsedTimer);
    rig?.abort();
  });

  return (
    <div class="grid h-full grid-rows-[auto_1fr]">
      <div class="flex items-center gap-4 border-b border-background-offset px-4 py-2 text-xs">
        <button
          type="button"
          onClick={props.onBack}
          disabled={recording()}
          class="text-foreground-muted hover:text-foreground disabled:opacity-50"
        >
          ← Back
        </button>
        <span class="truncate font-semibold">{props.session.lessonTitle}</span>
        <span class="font-mono tabular-nums">
          {(elapsedMs() / 1000).toFixed(1)}s
        </span>
        <span class="truncate text-foreground-muted">
          Click any highlightable span · Esc = clear · Space = auto-pause
        </span>
        <span class="truncate font-mono text-primary">{lastEmit()}</span>
        <Show when={micError()}>
          <span class="text-diagnostic-error">Mic error: {micError()}</span>
        </Show>
        <div class="ml-auto flex items-center gap-2">
          <Show
            when={recording()}
            fallback={
              <button
                type="button"
                onClick={onStart}
                class="rounded bg-red-500 px-3 py-1 text-xs font-medium text-white"
              >
                ● Start recording
              </button>
            }
          >
            <button
              type="button"
              onClick={onStop}
              class="rounded bg-background-offset px-3 py-1 text-xs font-medium"
            >
              ■ Stop
            </button>
          </Show>
        </div>
      </div>

      <div class="min-h-0">
        <CodeRunnerProvider
          starter={{ files: starter.files, activeFile: starter.activeFile }}
        >
          <Wire
            articleSlot={() => (
              <div
                ref={(el) => (articleRef = el)}
                onClick={onArticleClick}
                class="h-full overflow-auto"
              >
                <style>{`
                  [data-mdx-id]:hover {
                    outline: 2px dashed rgb(237 28 36 / 0.5);
                    cursor: pointer;
                  }
                `}</style>
                <LessonArticlePane Body={props.session.lessonBody} />
              </div>
            )}
            toolbarLeft={() => (
              <span class="truncate text-sm font-semibold">
                {props.session.lessonTitle}
              </span>
            )}
            onCircuitChange={(json) => {
              if (!recording()) return;
              dispatcher.emit({
                t: now(),
                type: "wire:set-circuit",
                circuit: json,
              });
            }}
            onCameraChange={flushCamera}
          />
        </CodeRunnerProvider>
      </div>
    </div>
  );
}

/* ------------------------------ Stage 3 ------------------------------ */

function EditStage(props: {
  initialEvents: ReplayEvent[];
  audio: AudioRecording | null;
  session: RecorderSession;
  onPublished: (id: string) => void;
  onBack: () => void;
}) {
  const { effectiveTheme, favoriteLight, favoriteDark } = useTheme();
  const monacoThemeName = () =>
    resolvePaletteId({
      favoriteLight: favoriteLight(),
      favoriteDark: favoriteDark(),
      effectiveKind: effectiveTheme(),
    });
  const tabSize = useTabSize();

  const [events, setEvents] = createSignal<ReplayEvent[]>(props.initialEvents);
  const [undoStack, setUndoStack] = createSignal<ReplayEvent[][]>([]);
  const [publishing, setPublishing] = createSignal(false);
  const [publishError, setPublishError] = createSignal<string | null>(null);
  const [highlightTarget, setHighlightTarget] = createSignal("editor:line:1");
  const [controller, setController] = createSignal<ReplayController | null>(
    null,
  );
  /** Current playback position — the source of truth is the ReplayController
   * once mounted. Author inserts land at the playhead via this accessor. */
  const scrubMs = () => controller()?.currentMs() ?? 0;
  const [tStart, setTStart] = createSignal(0);
  const [tEnd, setTEnd] = createSignal(props.audio?.durationMs ?? 0);

  // Blob URL is stable across event edits (same audio). The preview
  // re-mounts when the events-array identity changes — that resets audio
  // playback, which is fine for a dev tool.
  const audioUrl = props.audio ? URL.createObjectURL(props.audio.blob) : null;
  onCleanup(() => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
  });

  // Duration-of-truth is the recorded audio length, not the last event.
  // The author may go silent for the final stretch — no events there,
  // but the audio continues.
  const duration = () => props.audio?.durationMs ?? 0;

  const pushUndo = () => setUndoStack((prev) => [...prev, events()]);
  const onUndo = () => {
    const stack = undoStack();
    const prev = stack[stack.length - 1];
    if (!prev) return;
    setEvents(prev);
    setUndoStack(stack.slice(0, -1));
  };

  const starterFiles = () =>
    props.session.kind === "code" || props.session.kind === "wire"
      ? props.session.starter.files
      : {};
  const starterActiveFile = () =>
    props.session.kind === "code" || props.session.kind === "wire"
      ? props.session.starter.activeFile
      : "";

  const onCrop = () => {
    pushUndo();
    setEvents(
      cropEvents(
        events(),
        starterFiles(),
        starterActiveFile(),
        tStart(),
        tEnd(),
      ),
    );
    setTStart(0);
    setTEnd(duration());
  };

  const onInsertHighlight = () => {
    pushUndo();
    setEvents(insertHighlight(events(), scrubMs(), highlightTarget(), 2500));
  };

  const onInsertHighlightClear = () => {
    pushUndo();
    setEvents(insertHighlightClear(events(), scrubMs()));
  };

  const onInsertAutoPause = () => {
    pushUndo();
    setEvents(insertAutoPause(events(), scrubMs(), "button"));
  };

  const onPublish = async () => {
    setPublishing(true);
    setPublishError(null);
    try {
      const createdAt = new Date().toISOString();
      const audioMeta = props.audio
        ? {
            audioExtension: props.audio.codec.extension,
            audioMime: props.audio.codec.storageMime,
          }
        : {};
      const metadata =
        props.session.kind === "code"
          ? {
              createdAt,
              kind: "code" as const,
              starterId: props.session.starter.id,
              starterTitle: props.session.starter.title,
              activeFile: props.session.starter.activeFile,
              durationMs: duration(),
              ...audioMeta,
            }
          : props.session.kind === "wire"
            ? {
                createdAt,
                kind: "wire" as const,
                lessonId: props.session.lessonId,
                lessonTitle: props.session.lessonTitle,
                starterId: props.session.starter.id,
                durationMs: duration(),
                ...audioMeta,
              }
            : {
                createdAt,
                kind: "reading" as const,
                lessonId: props.session.lessonId,
                lessonTitle: props.session.lessonTitle,
                durationMs: duration(),
                ...audioMeta,
              };
      // Blob is already Duration-stamped by the recorder rig (so the
      // edit preview's <audio> can report a finite `audio.duration`
      // without waiting for publish).
      const audioBytes = props.audio
        ? new Uint8Array(await props.audio.blob.arrayBuffer())
        : null;
      const audioExtension = props.audio?.codec.extension;
      const bundle = encodeBundle({
        events: events(),
        metadata,
        audio: audioBytes,
      });
      const id = await hashBundle(bundle);

      const uploads: Promise<unknown>[] = [
        uploadRecordingAsset({
          data: {
            id,
            asset: "events",
            base64: textToBase64(encodeEvents(events())),
          },
        }),
        uploadRecordingAsset({
          data: {
            id,
            asset: "metadata",
            base64: textToBase64(JSON.stringify(metadata)),
          },
        }),
      ];
      if (audioBytes) {
        uploads.push(
          uploadRecordingAsset({
            data: {
              id,
              asset: "audio",
              base64: bytesToBase64(audioBytes),
              audioExtension,
            },
          }),
        );
      }
      await Promise.all(uploads);

      props.onPublished(id);
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : String(err));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div class="grid h-full min-h-0 grid-rows-[1fr_auto]">
      {/* Row 1: live preview — same split-playback UI the student sees */}
      <div class="min-h-0">
        <Show
          when={audioUrl}
          fallback={
            <div class="flex h-full items-center justify-center text-xs text-foreground-muted">
              No audio recorded — nothing to preview.
            </div>
          }
        >
          {(url) => (
            <Switch>
              <Match when={props.session.kind === "code"}>
                <CodeRunnerProvider
                  starter={{
                    files: starterFiles(),
                    activeFile: starterActiveFile(),
                  }}
                  createWorker={createCodeRunnerWorker}
                >
                  <CodeRunner
                    monacoTheme={monacoThemeName}
                    tabSize={tabSize}
                    registerThemes={registerThemes}
                    recording={{ events: events(), audioUrl: url() }}
                    onReplayReady={setController}
                    autoFocusRecording
                    toolbarLeft={() => (
                      <span class="truncate text-sm font-semibold">
                        Student preview ·{" "}
                        {props.session.kind === "code"
                          ? props.session.starter.title
                          : ""}
                      </span>
                    )}
                  />
                </CodeRunnerProvider>
              </Match>
              <Match when={props.session.kind === "wire"}>
                <CodeRunnerProvider
                  starter={{
                    files: starterFiles(),
                    activeFile: starterActiveFile(),
                  }}
                >
                  <Wire
                    recording={{ events: events(), audioUrl: url() }}
                    onReplayReady={setController}
                    toolbarLeft={() => (
                      <span class="truncate text-sm font-semibold">
                        Student preview ·{" "}
                        {props.session.kind === "wire"
                          ? props.session.lessonTitle
                          : ""}
                      </span>
                    )}
                    articleSlot={
                      props.session.kind === "wire"
                        ? () => (
                            <LessonArticlePane
                              Body={
                                props.session.kind === "wire"
                                  ? props.session.lessonBody
                                  : ((() => null) as Component)
                              }
                            />
                          )
                        : undefined
                    }
                  />
                </CodeRunnerProvider>
              </Match>
              <Match when={props.session.kind === "reading"}>
                <div class="h-full overflow-auto">
                  <ReadingLesson
                    title={
                      props.session.kind === "reading"
                        ? props.session.lessonTitle
                        : ""
                    }
                    Body={
                      props.session.kind === "reading"
                        ? props.session.lessonBody
                        : ((() => null) as Component)
                    }
                    recording={{ events: events(), audioUrl: url() }}
                  />
                </div>
              </Match>
            </Switch>
          )}
        </Show>
      </div>

      {/* Row 2: all the edit controls */}
      <div class="border-t border-background-offset bg-background">
        <div class="mx-auto max-w-5xl px-6 py-4 text-xs">
          <div class="flex items-center gap-3">
            <button
              type="button"
              onClick={props.onBack}
              class="text-foreground-muted hover:text-foreground"
            >
              ← Back
            </button>
            <h2 class="text-sm font-semibold">Edit recording</h2>
            <span class="font-mono text-foreground-muted">
              {events().length} events · {(duration() / 1000).toFixed(2)}s
              {props.audio
                ? ` · audio ${(props.audio.blob.size / 1024).toFixed(1)} KB (${props.audio.codec.extension})`
                : " · no audio"}
            </span>
          </div>

          <Show when={audioUrl}>
            {(url) => (
              <div class="mt-3 rounded border border-background-offset p-2">
                <ReplayTimeline
                  controller={controller}
                  audioUrl={url()}
                  events={events()}
                />
              </div>
            )}
          </Show>

          <div class="mt-3 grid gap-3 md:grid-cols-2">
            <div class="space-y-2 rounded border border-background-offset p-3">
              <div class="font-medium">Markers @ playhead</div>
              <div class="font-mono text-foreground-muted">
                t = {(scrubMs() / 1000).toFixed(2)}s
              </div>
              <div class="flex flex-wrap items-end gap-2">
                <input
                  type="text"
                  value={highlightTarget()}
                  onInput={(e) => setHighlightTarget(e.currentTarget.value)}
                  class="w-48 rounded border border-background-offset bg-background px-2 py-1"
                  placeholder="editor:line:12"
                />
                <button
                  type="button"
                  onClick={onInsertHighlight}
                  class="rounded border border-background-offset px-2 py-1 hover:bg-background-offset"
                >
                  + Highlight
                </button>
                <button
                  type="button"
                  onClick={onInsertHighlightClear}
                  class="rounded border border-background-offset px-2 py-1 hover:bg-background-offset"
                >
                  + Clear highlight
                </button>
                <button
                  type="button"
                  onClick={onInsertAutoPause}
                  class="rounded border border-background-offset px-2 py-1 hover:bg-background-offset"
                >
                  + Auto-pause
                </button>
              </div>
            </div>

            <div class="space-y-2 rounded border border-background-offset p-3">
              <div class="font-medium">Crop</div>
              <ScrubRow
                label="tStart"
                value={tStart()}
                max={duration()}
                onInput={setTStart}
              />
              <ScrubRow
                label="tEnd"
                value={tEnd()}
                max={duration()}
                onInput={setTEnd}
              />
              <button
                type="button"
                onClick={onCrop}
                class="rounded border border-background-offset px-2 py-1 hover:bg-background-offset"
              >
                Trim outside [tStart, tEnd]
              </button>
            </div>
          </div>

          <div class="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={onUndo}
              disabled={undoStack().length === 0}
              class="rounded border border-background-offset px-2 py-1 hover:bg-background-offset disabled:opacity-50"
            >
              Undo
            </button>
            <button
              type="button"
              onClick={onPublish}
              disabled={publishing()}
              class="ml-auto rounded bg-primary px-3 py-1.5 font-medium text-background disabled:opacity-50"
            >
              {publishing() ? "Publishing…" : "Publish → R2"}
            </button>
          </div>

          <Show when={publishError()}>
            <div class="mt-2 text-diagnostic-error">
              Error: {publishError()}
            </div>
          </Show>
        </div>
      </div>
    </div>
  );
}

function ScrubRow(props: {
  label: string;
  value: number;
  max: number;
  onInput: (v: number) => void;
}): JSX.Element {
  return (
    <div class="flex items-center gap-2">
      <span class="w-14 text-foreground-muted">{props.label}</span>
      <input
        type="range"
        min={0}
        max={Math.max(1, Math.round(props.max))}
        step={10}
        value={props.value}
        onInput={(e) => props.onInput(Number(e.currentTarget.value))}
        class="flex-1 accent-primary"
      />
      <span class="w-20 text-right font-mono tabular-nums">
        {(props.value / 1000).toFixed(2)}s
      </span>
    </div>
  );
}

/* ----------------------------- Published ----------------------------- */

function PublishedStage(props: { id: string; session: RecorderSession }) {
  const lessonTitle = () => props.session.lessonTitle;
  const snippet = () => `recording: "${props.id}",`;

  return (
    <div class="mx-auto max-w-2xl px-6 py-10">
      <h2 class="text-lg font-semibold">Uploaded to R2</h2>
      <p class="mt-2 text-sm text-foreground-muted">
        <Show when={lessonTitle()} fallback={<>Recording id:</>}>
          Recording for <span class="font-medium">{lessonTitle()}</span>. Paste
          the line below into that lesson's <code>meta.&lt;locale&gt;.ts</code>:
        </Show>
      </p>

      <CopyRow label="Snippet" value={snippet()} mono multiline />
      <CopyRow label="Id only" value={props.id} mono />
    </div>
  );
}

function CopyRow(props: {
  label: string;
  value: string;
  mono?: boolean;
  multiline?: boolean;
}) {
  const [copied, setCopied] = createSignal(false);
  return (
    <div class="mt-4">
      <div class="mb-1 font-mono text-[10px] uppercase tracking-widest text-foreground-subtle">
        {props.label}
      </div>
      <div class="flex items-stretch gap-2 rounded border border-background-offset bg-background-offset">
        <code
          classList={{
            "flex-1 px-3 py-2 text-xs": true,
            "font-mono": !!props.mono,
            truncate: !props.multiline,
            "whitespace-pre-wrap break-all": !!props.multiline,
          }}
        >
          {props.value}
        </code>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(props.value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          class="shrink-0 border-l border-background-offset px-3 text-xs hover:bg-background"
        >
          {copied() ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

type RecorderRig = {
  /** Stop recording, resolve with the blob + codec negotiated at start. */
  stop(): Promise<AudioRecording | null>;
  /** Abort without producing a blob (used in onCleanup). */
  abort(): void;
};

export type AudioRecording = {
  blob: Blob;
  codec: RecorderCodec;
  /** Recorded length in ms, measured against the shared AudioContext
   *  clock between MediaRecorder `start` and `stop`. This is the source
   *  of truth for the recording's duration — event timestamps only go
   *  up to the last event, which may be well before recording stopped. */
  durationMs: number;
};

/**
 * Wire mic → AudioContext → MediaStreamDestination → MediaRecorder so that
 * `audioCtx.currentTime` is the single clock shared with all event producers.
 * The dispatcher's `setClock` is pinned to `audioCtx.currentTime - t0Audio`
 * the moment MediaRecorder's `start` event fires, which aligns event
 * timestamps with the recorded audio's playback timeline.
 */
async function startAudioRig(
  dispatcher: EventDispatcher,
): Promise<RecorderRig> {
  const codec = chooseRecorderCodec();
  if (!codec) {
    throw new Error("No supported MediaRecorder audio codec in this browser.");
  }
  const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const AudioCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtor) {
    micStream.getTracks().forEach((t) => t.stop());
    throw new Error("AudioContext not supported");
  }
  const audioCtx = new AudioCtor();
  if (audioCtx.state === "suspended") await audioCtx.resume();
  const source = audioCtx.createMediaStreamSource(micStream);
  const dest = audioCtx.createMediaStreamDestination();
  source.connect(dest);

  const chunks: Blob[] = [];
  const mediaRecorder = new MediaRecorder(dest.stream, {
    mimeType: codec.recorderMime,
  });
  mediaRecorder.addEventListener("dataavailable", (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  });

  const started = new Promise<void>((resolve) => {
    mediaRecorder.addEventListener("start", () => resolve(), { once: true });
  });
  mediaRecorder.start(100);
  await started;
  const t0Audio = audioCtx.currentTime;
  dispatcher.setClock(() =>
    Math.round((audioCtx.currentTime - t0Audio) * 1000),
  );

  const teardown = () => {
    dispatcher.setClock(null);
    micStream.getTracks().forEach((t) => t.stop());
    source.disconnect();
    void audioCtx.close();
  };

  return {
    async stop(): Promise<AudioRecording | null> {
      if (mediaRecorder.state === "inactive") {
        teardown();
        return null;
      }
      const stopped = new Promise<Blob>((resolve) => {
        mediaRecorder.addEventListener(
          "stop",
          () => resolve(new Blob(chunks, { type: codec.storageMime })),
          { once: true },
        );
      });
      // Capture the AudioContext timestamp against the same `t0Audio`
      // that pins event timestamps, so recording length and event
      // timestamps share one clock. Must happen before `stop()` because
      // `audioCtx.close()` in teardown will freeze currentTime.
      const durationMs = Math.round((audioCtx.currentTime - t0Audio) * 1000);
      mediaRecorder.stop();
      const rawBlob = await stopped;
      teardown();
      // Re-mux the MediaRecorder WebM into a seekable one before anyone
      // binds an `<audio>` to it. MediaRecorder output ships without
      // `Cues` and without `Duration`, so Chrome's FFmpegDemuxer fires
      // `PIPELINE_ERROR_READ: FFmpegDemuxer: demuxer seek failed` on
      // any seek past the buffered edge, and `audio.duration` reports
      // Infinity. ts-ebml rebuilds the metadata with a real `Duration`
      // + `SeekHead` + `Cues` (byte offsets for every cluster) so both
      // problems go away in one pass. Other codecs (ogg/mp4) carry
      // duration + seek tables natively.
      const blob = codec.needsWebmDurationFix
        ? await makeWebmSeekable(rawBlob, durationMs)
        : rawBlob;
      return { blob, codec, durationMs };
    },
    abort() {
      if (mediaRecorder.state !== "inactive") mediaRecorder.stop();
      teardown();
    },
  };
}

/**
 * Rebuild a MediaRecorder WebM so Chrome/Firefox can seek within it
 * without downloading the full file first. ts-ebml scans the blob,
 * collects cluster byte offsets into a Cues table, writes a SeekHead,
 * stamps a real Duration, and splices the rebuilt metadata back over
 * the original Segment prefix. The clusters themselves are untouched.
 *
 * Implementation notes:
 *  - `reader.duration` is in TimestampScale units; MediaRecorder's
 *    default TimestampScale is 1,000,000 ns (= 1 ms), so our
 *    `durationMs` matches units directly. If MediaRecorder ever
 *    changes its default we'd need to rescale.
 *  - `reader.metadataSize` is the byte offset where the first cluster
 *    begins — slicing from there yields the body unchanged.
 *  - The whole blob has to fit in memory for the decode pass. Fine
 *    for audio-only (typ. 10-30 MB per lesson); if we ever record
 *    video, revisit with a streaming decoder.
 */
async function makeWebmSeekable(blob: Blob, durationMs: number): Promise<Blob> {
  const { Decoder, Reader, tools } = await import("ts-ebml");
  const buf = await blob.arrayBuffer();
  const decoder = new Decoder();
  const reader = new Reader();
  reader.logging = false;
  const elms = decoder.decode(buf);
  for (const elm of elms) reader.read(elm);
  reader.stop();
  const refinedMetadata = tools.makeMetadataSeekable(
    reader.metadatas,
    durationMs,
    reader.cues,
  );
  const body = buf.slice(reader.metadataSize);
  return new Blob([refinedMetadata, body], { type: blob.type });
}

function textToBase64(text: string): string {
  // Covers UTF-8 safely; browser `btoa` can't handle multi-byte directly.
  const bytes = new TextEncoder().encode(text);
  return bytesToBase64(bytes);
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  // Chunk to avoid blowing out the call stack on large blobs.
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(
      null,
      bytes.subarray(i, i + chunk) as unknown as number[],
    );
  }
  return btoa(bin);
}
