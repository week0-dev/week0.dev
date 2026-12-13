import { Show, createMemo } from "solid-js";
import { CaretRightIcon } from "@week0/icons/CaretRightIcon";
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
};

function formatMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const mm = Math.floor(totalSeconds / 60);
  const ss = totalSeconds % 60;
  return `${mm.toString().padStart(2, "0")}:${ss.toString().padStart(2, "0")}`;
}

/** Tiny inline spinner — SVG circle with an animated arc. Palette-tracking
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
      // private mode / quota — ignore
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

  const transportLabel = () => {
    if (isLoading()) return "Loading replay";
    if (isPlaying()) return "Pause replay";
    return "Play replay";
  };

  return (
    <div
      class="flex min-w-0 items-center gap-3"
      data-testid="replay-controls"
      aria-label="Replay controls"
    >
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
      <div class="w-96">
        <SeekBar
          valueMs={currentMs()}
          maxMs={durationMs()}
          events={seekBarEvents()}
          onInput={onSeek}
          disabled={!enabled()}
          ariaLabel="Seek replay"
        />
      </div>
      <span class="w-20 shrink-0 text-right font-mono text-[10px] text-foreground-muted tabular-nums">
        {formatMs(currentMs())} / {formatMs(durationMs())}
      </span>
      <HoverCard
        placement="top"
        interactive
        content={() => (
          <div class="flex items-center gap-2" data-testid="volume-popover">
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
            onClick={onToggleMute}
            disabled={!enabled()}
            class="flex h-7 w-7 items-center justify-center rounded border border-background-offset hover:bg-background-offset disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={volumePct() === 0 ? "Unmute" : "Mute"}
            title={volumePct() === 0 ? "Unmute" : "Mute"}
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
    </div>
  );
}
