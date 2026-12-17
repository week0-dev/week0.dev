import { createSignal, onCleanup, type Accessor } from "solid-js";
import {
  EventDispatcher,
  NullFileSink,
  ReplayEngine,
  type FileSink,
  type ReplayEvent,
  type WireSink,
} from "@week0/events";
import { createReplayClock } from "./clock";
import { createHTMLAudioAdapter } from "./audio-adapter";
import type { AdapterStatus, PlaybackState } from "./types";
import { replayTrace } from "./trace";

export type ReplayControllerOptions = {
  events: readonly ReplayEvent[];
  /** The <audio> element to drive. Bound synchronously inside this factory. */
  audio: HTMLAudioElement;
  /** Starting FileSink. Omit for NullFileSink; callers can `swapSink` later. */
  initialSink?: FileSink;
  /** Wire-variant snapshot sink (circuit JSON + view). */
  wireSink?: WireSink;
  /** Reading-variant: expose an EventDispatcher that re-emits highlight
   *  events so a HighlightOverlay subscriber can react. */
  withOverlayDispatcher?: boolean;
  /** Delay before surfacing adapter seeking/waiting as a `loading` state.
   *  Default 120ms - buffered seeks resolve faster than this and never
   *  flash a spinner. Tests pass 0 for deterministic transitions. */
  loadingDebounceMs?: number;
};

export type ReplayController = {
  // single source of truth for UI
  state: Accessor<PlaybackState>;
  currentMs: Accessor<number>;
  durationMs: Accessor<number>;
  volume: Accessor<number>;
  // intents - all transitions are captured in play/pause/seek. There is
  // no separate `resume()`: play() from `auto-paused` clears the engine
  // auto-pause flag before starting, play() from `ended` rewinds to 0.
  play(): Promise<void>;
  pause(): void;
  seek(ms: number): void;
  setVolume(v: number): void;
  /** Replace the engine's FileSink and catch it up to the current clock.
   *  Callers in @week0/editor construct a MonacoFileSink here. */
  swapSink(sink: FileSink): void;
  /** Reset to NullFileSink (e.g. editor unmounted). */
  clearSink(): void;
  /** Reading variant hook - present only when `withOverlayDispatcher: true`. */
  overlayDispatcher?: EventDispatcher;
};

export function createReplayController(
  opts: ReplayControllerOptions,
): ReplayController {
  const adapter = createHTMLAudioAdapter();

  // Duration is the recorded audio's length. Reading it off the bound
  // `<audio>` element avoids the old events-last heuristic - if the
  // author went silent for the last 30s of a recording there are no
  // trailing events, but the audio still has samples there.
  const durationMs = adapter.durationMs;

  const clock = createReplayClock({ totalDurationMs: durationMs });
  const [currentMs, setCurrentMs] = createSignal(0);
  const [state, setState] = createSignal<PlaybackState>({ kind: "paused" });
  // Plain variable (not signal) - transitions are driven synchronously
  // from intent calls and adapter.onStatusChange callbacks.
  let wantsPlaying = false;

  const clockUnsub = clock.subscribe((t) => setCurrentMs(t));

  const overlayDispatcher = opts.withOverlayDispatcher
    ? (() => {
        const d = new EventDispatcher();
        d.setTrace(false);
        return d;
      })()
    : undefined;

  const engine = new ReplayEngine({
    events: opts.events,
    sink: opts.initialSink ?? new NullFileSink(),
    clock,
    wireSink: opts.wireSink,
    onHighlight: overlayDispatcher
      ? (e) => overlayDispatcher.emit(e)
      : undefined,
    onHighlightClear: overlayDispatcher
      ? (e) => overlayDispatcher.emit(e)
      : undefined,
  });

  adapter.bind(opts.audio);

  const LOADING_DEBOUNCE_MS = opts.loadingDebounceMs ?? 120;
  let pendingLoadingTimer: ReturnType<typeof setTimeout> | null = null;
  const clearPendingLoading = () => {
    if (pendingLoadingTimer !== null) {
      clearTimeout(pendingLoadingTimer);
      pendingLoadingTimer = null;
    }
  };

  /** Compose wantsPlaying + adapter status + current state → next state.
   *  Called synchronously after any intent change or adapter event. */
  const syncState = (a: AdapterStatus = adapter.status()) => {
    const s = state();

    // Engine terminal states hold until explicit transition (resume / seek).
    if (s.kind === "auto-paused" || s.kind === "ended") return;

    if (a.kind === "error") {
      clearPendingLoading();
      if (s.kind !== "error" || s.message !== a.message) {
        setState({ kind: "error", message: a.message });
        clock.pause();
      }
      return;
    }

    if (s.kind === "error") return; // require explicit seek-recovery

    if (!wantsPlaying) {
      clearPendingLoading();
      if (s.kind !== "paused") {
        setState({ kind: "paused" });
        clock.pause();
      }
      return;
    }

    switch (a.kind) {
      case "ready":
        clearPendingLoading();
        if (s.kind !== "playing") {
          setState({ kind: "playing" });
          clock.play();
        }
        break;
      case "seeking":
      case "waiting": {
        const reason: "seeking" | "buffering" =
          a.kind === "seeking" ? "seeking" : "buffering";
        // Already loading with the right reason - nothing to schedule.
        if (s.kind === "loading" && s.reason === reason) break;
        // Already loading with a different reason - swap immediately.
        if (s.kind === "loading") {
          setState({ kind: "loading", reason });
          break;
        }
        // Not yet loading. When the debounce is zero, transition
        // immediately; else defer so a buffered seek that resolves
        // quickly never surfaces as a spinner.
        if (LOADING_DEBOUNCE_MS <= 0) {
          setState({ kind: "loading", reason });
          clock.pause();
          break;
        }
        if (pendingLoadingTimer !== null) break;
        pendingLoadingTimer = setTimeout(() => {
          pendingLoadingTimer = null;
          const nowStatus = adapter.status();
          if (nowStatus.kind !== "seeking" && nowStatus.kind !== "waiting") {
            return; // adapter already resolved; let the status-change path handle it
          }
          if (!wantsPlaying) return;
          const curState = state();
          if (curState.kind === "auto-paused" || curState.kind === "ended")
            return;
          const nextReason: "seeking" | "buffering" =
            nowStatus.kind === "seeking" ? "seeking" : "buffering";
          setState({ kind: "loading", reason: nextReason });
          clock.pause();
        }, LOADING_DEBOUNCE_MS);
        break;
      }
      case "idle":
        break;
    }
  };

  const adapterUnsub = adapter.onStatusChange((s) => syncState(s));

  const pauseUnsub = engine.onPauseChange((paused, reason) => {
    if (paused && reason === "auto-pause") {
      const resumeOn = engine.autoPauseResumeOn() ?? undefined;
      setState({ kind: "auto-paused", resumeOn });
      wantsPlaying = false;
      clock.pause();
      adapter.pause();
      replayTrace("controller: auto-pause", { resumeOn });
    }
  });
  // "Ended" is driven by the audio element, not the event stream. A
  // recording's event timestamps can end well before the audio does (the
  // author went silent for the last 30s) - the UI should keep playing
  // until the actual audio buffer ends.
  const endUnsub = adapter.onEnded(() => {
    setState({ kind: "ended" });
    wantsPlaying = false;
    clock.pause();
    adapter.pause();
    replayTrace("controller: ended");
  });

  const clamp = (ms: number) => {
    const total = durationMs();
    if (total <= 0) return Math.max(0, ms);
    return Math.max(0, Math.min(ms, total));
  };

  onCleanup(() => {
    clearPendingLoading();
    clockUnsub();
    adapterUnsub();
    pauseUnsub();
    endUnsub();
    engine.stop();
    adapter.unbind();
    clock.dispose();
  });

  return {
    state,
    currentMs,
    durationMs,
    volume: adapter.volume,
    overlayDispatcher,
    async play() {
      const s = state();
      if (s.kind === "auto-paused") {
        // Clear the engine's auto-pause flag so the next clock tick can
        // apply events forward again; transition the FSM out of the
        // terminal state so syncState will respond to adapter status.
        engine.resume();
        setState({ kind: "paused" });
      } else if (s.kind === "ended") {
        // Replay-from-start when the user hits Play after the recording
        // ran out. Rewind the clock + engine + adapter atomically.
        clock.seek(0);
        engine.seek(0);
        adapter.seek(0);
        setState({ kind: "paused" });
      } else if (s.kind === "error") {
        // Error recovery: rebind the adapter and drop to paused so the
        // next sync can promote it to playing if adapter is ready.
        adapter.unbind();
        adapter.bind(opts.audio);
        setState({ kind: "paused" });
      }
      wantsPlaying = true;
      await adapter.play();
      syncState();
    },
    pause() {
      wantsPlaying = false;
      adapter.pause();
      syncState();
    },
    seek(ms) {
      const target = clamp(ms);
      const s = state();

      // Transition terminal/recoverable states to `paused` BEFORE the seek
      // so syncState() doesn't short-circuit on auto-paused/ended.
      if (s.kind === "auto-paused") {
        engine.resume();
        setState({ kind: "paused" });
      }
      if (s.kind === "ended") {
        setState({ kind: "paused" });
      }
      if (s.kind === "error") {
        adapter.unbind();
        adapter.bind(opts.audio);
        setState({ kind: "paused" });
      }

      clock.seek(target);
      // User-initiated seeks skip auto-pause triggers in the apply range.
      // Auto-pauses only fire during organic clock-tick advancement.
      engine.seekSilent(target);
      adapter.seek(target);
      syncState();
      replayTrace("controller: seek", { target });
    },
    setVolume(v) {
      adapter.setVolume(v);
    },
    swapSink(sink) {
      engine.swapSink(sink);
    },
    clearSink() {
      engine.swapSink(new NullFileSink());
    },
  };
}
