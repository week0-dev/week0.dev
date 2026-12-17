import { Show, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";
import { CaretRightIcon } from "@week0/icons/CaretRightIcon";
import { PaneCloseIcon } from "@week0/icons/PaneCloseIcon";
import { PaneOpenIcon } from "@week0/icons/PaneOpenIcon";
import { PauseIcon } from "@week0/icons/PauseIcon";
import { SoundIcon } from "@week0/icons/SoundIcon";
import { MutedIcon } from "@week0/icons/MutedIcon";
import { Hint, HoverCard, SeekBar, type SeekBarEvent } from "@week0/ui";
import type { ReplayController } from "@week0/replay";

const AUTO_PAUSE_HINT_KEY = "replay:auto-pause-hint:v1";
const AUTO_PAUSE_HINT_DURATION_MS = 10_000;

export type ReplayControlsProps = {
  /** When provided, binds play/scrubber/volume to a live replay controller.
   * When omitted, the controls remain a disabled visual stub so callers that
   * render ReplayControls unconditionally still work before a recording is
   * loaded. */
  controller?: ReplayController;
  /** Optional events to render as notches on the seek bar. Pass the same
   *  array of ReplayEvents from the recording. */
  events?: readonly { t: number; type: string }[];
  /** Toggle the replay pane in the host layout. When provided, a toggle
   *  button renders to the left of play. Its icon swaps based on
   *  `isOpen()` - close-X when the pane is open, a layout glyph when
   *  it's closed. */
  onToggle?: () => void;
  /** Current open/closed state of the pane. Typically the `isOpen`
   *  returned by `createReplayPaneLifecycle`. */
  isOpen?: () => boolean;
  /** Reset the replay to position 0 and clear any persisted progress.
   *  Shown as the primary action in the error modal when provided. */
  onResetToStart?: () => void;
};

function formatMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const mm = Math.floor(totalSeconds / 60);
  const ss = totalSeconds % 60;
  return `${mm.toString().padStart(2, "0")}:${ss.toString().padStart(2, "0")}`;
}

/** Tiny inline spinner - SVG circle with an animated arc. Palette-tracking
 *  via `stroke-current`. */
function Spinner(props: { class?: string }) {
  return (
    <svg
      class={`animate-spin ${props.class ?? ""}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        stroke-width="3"
        opacity="0.25"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        stroke-width="3"
        stroke-linecap="round"
      />
    </svg>
  );
}

export function ReplayControls(props: ReplayControlsProps) {
  const enabled = () => Boolean(props.controller);
  const state = () => props.controller?.state() ?? { kind: "paused" as const };
  const isPlaying = () => state().kind === "playing";
  const isLoading = () => state().kind === "loading";
  const isAutoPaused = () => state().kind === "auto-paused";

  // Pop up a modal whenever the adapter surfaces an error - the controls
  // otherwise just appear frozen (seek early-returns while status is
  // `error`). Track the last dismissed message so the modal re-opens
  // only for a *new* error, not for the one the user already dismissed.
  const [dismissedError, setDismissedError] = createSignal<string | null>(null);
  const errorMessage = () => {
    const s = state();
    return s.kind === "error" ? s.message : null;
  };
  const showErrorModal = () => {
    const m = errorMessage();
    return m !== null && m !== dismissedError();
  };
  const dismissError = () => setDismissedError(errorMessage());

  const currentMs = () => props.controller?.currentMs() ?? 0;
  const durationMs = () => props.controller?.durationMs() ?? 0;
  const volumePct = () => Math.round((props.controller?.volume() ?? 0.8) * 100);

  const seekBarEvents = createMemo<SeekBarEvent[]>(() => {
    const events = props.events ?? [];
    const out: SeekBarEvent[] = [];
    for (const e of events) {
      if (e.type === "auto-pause") {
        out.push({ timeMs: e.t, kind: "auto-pause" });
      } else if (e.type === "marker") {
        out.push({ timeMs: e.t, kind: "marker" });
      } else if (e.type === "highlight") {
        out.push({ timeMs: e.t, kind: "highlight" });
      } else if (e.type === "run") {
        out.push({ timeMs: e.t, kind: "run" });
      }
    }
    return out;
  });

  const onTogglePlay = async () => {
    const c = props.controller;
    if (!c) return;
    if (isLoading()) return; // button is aria-busy; ignore clicks
    if (isPlaying()) c.pause();
    else await c.play();
  };

  const showAutoPauseHint = () => {
    if (!isAutoPaused()) return false;
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(AUTO_PAUSE_HINT_KEY) !== "1";
    } catch {
      return true;
    }
  };

  const markHintSeen = () => {
    try {
      window.localStorage.setItem(AUTO_PAUSE_HINT_KEY, "1");
    } catch {
      // private mode / quota - ignore
    }
  };

  const onSeek = (ms: number) => {
    props.controller?.seek(ms);
  };

  const onVolume = (e: InputEvent & { currentTarget: HTMLInputElement }) => {
    props.controller?.setVolume(Number(e.currentTarget.value) / 100);
  };

  const onToggleMute = () => {
    props.controller?.setVolume(volumePct() === 0 ? 0.8 : 0);
  };

  // Intercept Ctrl/Cmd+M so the browser's "mute tab" shortcut mutes
  // only our replay audio, not the whole page. Only engages when a
  // controller is bound (`enabled()`) - lessons without a recording
  // keep browser defaults.
  onMount(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!enabled()) return;
      if (e.altKey || e.shiftKey) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() !== "m") return;
      e.preventDefault();
      onToggleMute();
    };
    document.addEventListener("keydown", onKeyDown);
    onCleanup(() => document.removeEventListener("keydown", onKeyDown));
  });

  const transportLabel = () => {
    if (isLoading()) return "Loading replay";
    if (isPlaying()) return "Pause replay";
    return "Play replay";
  };

  return (
    <div
      class="flex w-full min-w-0 items-center gap-3"
      data-testid="replay-controls"
      aria-label="Replay controls"
    >
      <Show when={props.onToggle}>
        <HoverCard
          placement="bottom"
          content={() => (
            <div class="max-w-xs">
              {props.isOpen?.() ? "Close replay panel" : "Open replay panel"}
            </div>
          )}
        >
          {(ref) => (
            <button
              ref={ref}
              type="button"
              onClick={() => props.onToggle?.()}
              aria-label={
                props.isOpen?.() ? "Close replay pane" : "Open replay pane"
              }
              aria-pressed={props.isOpen?.() ? "true" : "false"}
              class="flex h-7 w-7 items-center justify-center rounded border border-background-offset text-foreground-muted hover:bg-background-offset hover:text-foreground"
            >
              <Show
                when={props.isOpen?.()}
                fallback={<PaneOpenIcon class="h-3.5 w-3.5" />}
              >
                <PaneCloseIcon class="h-3.5 w-3.5" />
              </Show>
            </button>
          )}
        </HoverCard>
      </Show>
      <Hint
        when={showAutoPauseHint}
        durationMs={AUTO_PAUSE_HINT_DURATION_MS}
        onSeen={markHintSeen}
        content={() => (
          <>
            Recording has been auto-paused. Press play when you're ready to
            continue.
          </>
        )}
      >
        {(ref) => (
          <button
            ref={ref as (el: HTMLButtonElement) => void}
            type="button"
            onClick={onTogglePlay}
            disabled={!enabled()}
            aria-busy={isLoading()}
            aria-label={transportLabel()}
            title={transportLabel()}
            class="flex h-7 w-7 items-center justify-center rounded border border-background-offset hover:bg-background-offset disabled:cursor-not-allowed disabled:opacity-50 aria-busy:pointer-events-none"
          >
            <Show when={isLoading()}>
              <Spinner class="h-3.5 w-3.5" />
            </Show>
            <Show when={!isLoading() && isPlaying()}>
              <PauseIcon class="h-3.5 w-3.5" />
            </Show>
            <Show when={!isLoading() && !isPlaying()}>
              <CaretRightIcon class="h-3.5 w-3.5" />
            </Show>
          </button>
        )}
      </Hint>
      <div class="flex-1 min-w-0">
        <SeekBar
          valueMs={currentMs()}
          maxMs={durationMs()}
          events={seekBarEvents()}
          onInput={onSeek}
          disabled={!enabled()}
          ariaLabel="Seek replay"
        />
      </div>
      <div class="flex shrink-0 flex-col items-stretch font-mono text-[9px] leading-tight text-foreground-muted tabular-nums">
        <span class="text-right">{formatMs(currentMs())}</span>
        <span class="border-t border-foreground-subtle text-right opacity-60">
          {formatMs(durationMs())}
        </span>
      </div>
      <HoverCard
        placement="top"
        trigger="click"
        content={() => (
          <div class="flex items-center gap-2" data-testid="volume-popover">
            <button
              type="button"
              onClick={onToggleMute}
              class="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-background-offset text-foreground-muted hover:bg-background-offset hover:text-foreground"
              aria-label={volumePct() === 0 ? "Unmute" : "Mute"}
              title={`${volumePct() === 0 ? "Unmute" : "Mute"} (Ctrl+M)`}
            >
              <Show
                when={volumePct() > 0}
                fallback={<MutedIcon class="h-3.5 w-3.5" />}
              >
                <SoundIcon class="h-3.5 w-3.5" />
              </Show>
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={volumePct()}
              onInput={onVolume}
              class="h-1 w-28 cursor-pointer accent-primary"
              aria-label="Volume"
            />
            <span class="w-9 shrink-0 text-right font-mono text-[11px] tabular-nums">
              {volumePct()}%
            </span>
          </div>
        )}
      >
        {(ref) => (
          <button
            ref={ref}
            type="button"
            disabled={!enabled()}
            class="flex h-7 w-7 items-center justify-center rounded border border-background-offset hover:bg-background-offset disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Volume"
            title="Volume"
          >
            <Show
              when={volumePct() > 0}
              fallback={<MutedIcon class="h-3.5 w-3.5" />}
            >
              <SoundIcon class="h-3.5 w-3.5" />
            </Show>
          </button>
        )}
      </HoverCard>
      <Show when={showErrorModal()}>
        <Portal>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="replay-error-title"
            class="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ "background-color": "rgba(0, 0, 0, 0.5)" }}
            onClick={(e) => {
              // Click on the backdrop (not the panel) dismisses.
              if (e.target === e.currentTarget) dismissError();
            }}
          >
            <div class="w-full max-w-md rounded border border-background-offset bg-background p-5 shadow-lg">
              <h2
                id="replay-error-title"
                class="text-sm font-semibold text-diagnostic-error"
              >
                Error with playback
              </h2>
              <p class="mt-2 text-xs text-foreground-muted">
                It looks like we had an error trying to load the replay for
                this. Check your connection. If this persists open an issue on
                github.
              </p>
              <p class="mt-3 whitespace-pre-wrap break-words font-mono text-[11px] text-foreground-subtle">
                {errorMessage()}
              </p>
              <div class="mt-4 flex justify-end gap-2">
                <Show when={props.onResetToStart}>
                  <button
                    type="button"
                    onClick={() => {
                      props.onResetToStart?.();
                      dismissError();
                    }}
                    class="rounded border border-accent-primary bg-accent-primary px-3 py-1 text-xs text-background hover:opacity-90"
                  >
                    Reset to start
                  </button>
                </Show>
                <button
                  type="button"
                  onClick={dismissError}
                  class="rounded border border-background-offset px-3 py-1 text-xs text-foreground hover:bg-background-offset"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </Portal>
      </Show>
    </div>
  );
}
