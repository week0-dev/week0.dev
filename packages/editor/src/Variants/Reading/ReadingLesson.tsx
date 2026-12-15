import {
  createSignal,
  onCleanup,
  onMount,
  Show,
  type Component,
} from "solid-js";
import { Dynamic, isServer } from "solid-js/web";
import { useNavigate } from "@tanstack/solid-router";
import type { EventDispatcher, ReplayEvent } from "@week0/events";
import { createReplayController, type ReplayController } from "@week0/replay";
import { CitationsProvider, CitationList } from "@week0/ui";
import { HighlightOverlay, ReplayControls } from "../../Panels";
import { createReplayProgressPersist } from "../../replay/progress-persist";
import { MarkdownCopy } from "@week0/markdown/copy";
import { LessonNav, type LessonNavLink } from "../../Shared";
import { ImplicitCompletionSentinel } from "../../Shared/CompletionSentinel/CompletionSentinel";

export type ReadingRecording = {
  events: readonly ReplayEvent[];
  audioUrl: string;
  /** Lesson slug path. Together with `recordingId` keys the scrub
   *  position in localStorage. Omit in previews without a lesson
   *  context. */
  lessonId?: string;
  /** SHA256 id the recording is stored under in R2. */
  recordingId?: string;
};

export type ReadingLessonProps = {
  title: string;
  Body: Component;
  /** URL that serves the prompt-bundle markdown projection for Copy. Omit
   * to hide the Copy Markdown button (e.g. per-user setting). */
  markdownUrl?: string;
  /** Previous lesson link; omit when at the start of the course. */
  prev?: LessonNavLink;
  /** Next lesson link; omit when at the end of the course. */
  next?: LessonNavLink;
  /** Skip-to-next-essential target; see `LessonNav`. */
  skip?: LessonNavLink;
  /** Skip-to-unread target; see `LessonNav`. */
  skipUnread?: LessonNavLink;
  /** Optional replay dispatcher; omitted = no replay. */
  dispatcher?: EventDispatcher;
  /** When present, the lesson mounts a hidden audio element + ReplayControls
   * and routes highlight / highlight-clear events through its overlay. The
   * `dispatcher` prop is ignored when a recording is active. */
  recording?: ReadingRecording;
};

// Elements where arrow keys mean "move the cursor," not "navigate away."
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function ReadingLesson(props: ReadingLessonProps) {
  const navigate = useNavigate();
  if (!isServer) {
    onMount(() => {
      const onKey = (e: KeyboardEvent) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        if (e.defaultPrevented) return;
        if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
        if (isEditableTarget(e.target)) return;
        if (e.key === "ArrowLeft" && props.prev) {
          e.preventDefault();
          void navigate({ to: props.prev.href });
        } else if (e.key === "ArrowRight" && props.next) {
          e.preventDefault();
          void navigate({ to: props.next.href });
        }
      };
      window.addEventListener("keydown", onKey);
      onCleanup(() => {
        window.removeEventListener("keydown", onKey);
      });
    });
  }

  // When a recording is present, build the replay controller once the
  // hidden <audio> element mounts. The controller owns an
  // `overlayDispatcher` that HighlightOverlay subscribes to; it
  // overrides `props.dispatcher`.
  const [controller, setController] = createSignal<ReplayController | null>(
    null,
  );
  let audioEl: HTMLAudioElement | undefined;

  onMount(() => {
    if (!props.recording || !audioEl) return;
    setController(
      createReplayController({
        events: props.recording.events,
        audio: audioEl,
        withOverlayDispatcher: true,
      }),
    );
  });

  const replayProgress = createReplayProgressPersist({
    controller: () => controller() ?? undefined,
    lessonId: () => props.recording?.lessonId,
    recordingId: () => props.recording?.recordingId,
  });

  const resetReplayToStart = () => {
    const c = controller();
    if (!c) return;
    replayProgress.clear();
    c.seek(0);
  };

  const overlayDispatcher = () =>
    controller()?.overlayDispatcher ?? props.dispatcher;

  return (
    <article class="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-5">
      <header class="flex items-center justify-between gap-4 border-b border-app-border pb-5 pt-5">
        <h1 class="text-3xl font-semibold tracking-tight">{props.title}</h1>
        <Show when={props.markdownUrl}>
          <MarkdownCopy markdownUrl={props.markdownUrl!} />
        </Show>
      </header>
      <Show when={props.recording}>
        {(rec) => (
          <>
            <div class="sticky top-0 z-30 -mx-6 flex items-center gap-3 border-b border-background-offset bg-background px-6 py-2">
              <ReplayControls
                controller={controller() ?? undefined}
                events={rec().events}
                onResetToStart={resetReplayToStart}
              />
            </div>
            <audio
              ref={(el) => (audioEl = el)}
              src={rec().audioUrl}
              preload="auto"
              class="hidden"
            />
          </>
        )}
      </Show>
      <CitationsProvider>
        <div class="prose max-w-none">
          <Dynamic component={props.Body} />
        </div>
        <CitationList />
      </CitationsProvider>
      <ImplicitCompletionSentinel />
      <LessonNav
        prev={props.prev}
        next={props.next}
        skip={props.skip}
        skipUnread={props.skipUnread}
      />
      <p class="-mt-2 text-center text-[11px] text-foreground-muted">
        Use <kbd class="font-mono">←</kbd> and <kbd class="font-mono">→</kbd> to
        move between lessons.
      </p>
      <HighlightOverlay dispatcher={overlayDispatcher()} />
    </article>
  );
}
