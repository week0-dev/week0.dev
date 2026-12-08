import { createSignal, type Accessor } from "solid-js";
import type { Clock } from "@week0/events";

type Disposer = () => void;

/**
 * Single source of truth for replay position.
 *
 * Why a self-owned clock instead of reading `audio.currentTime`:
 *
 *   - MediaRecorder's WebM/Opus output doesn't stamp duration into the
 *     header. Browsers see `audio.duration === Infinity` and silently
 *     drop `audio.currentTime` assignments made before the file loads
 *     — so a scrub before the audio buffers would move the UI but not
 *     the audio, and the next `onClockTick` would snap everything back
 *     to the audio's actual position (usually 0).
 *   - Audio element can stall on buffering, loses seeks on readyState
 *     transitions, and the native `timeupdate` fires at ~4 Hz which is
 *     visibly stuttery for a scrubber.
 *
 * Instead, `ReplayClock` is a plain Solid signal that advances via
 * `requestAnimationFrame` when playing. The `<audio>` element and the
 * `ReplayEngine` are both downstream consumers: play/pause/seek write
 * to the clock, and the audio-plumbing adapter pushes the resulting
 * position to the `<audio>` element and the engine. If the audio drops
 * a seek or stalls on buffering, the clock keeps advancing cleanly;
 * audio becomes silent-but-correct rather than silent-and-rewound.
 *
 * Implements `Clock` so `ReplayEngine` can `subscribe` to tick events.
 */
export type ReplayClock = Clock & {
  /** Reactive accessor for the current position (ms). Always within
   *  `[0, totalDurationMs]`. */
  readonly currentMs: Accessor<number>;
  /** Reactive accessor for whether rAF-driven advancement is active. */
  readonly playing: Accessor<boolean>;
  /** Clamp bound for `seek` + the play-loop end-of-stream cutoff. */
  readonly totalDurationMs: number;
  /** Start advancing. Idempotent. */
  play(): void;
  /** Stop advancing. Idempotent. */
  pause(): void;
  /** Jump to a specific position without starting/stopping. Clamped. */
  seek(ms: number): void;
  /** Detach the rAF loop + clear subscribers. */
  dispose(): void;
};

export type CreateReplayClockOptions = {
  /** Upper bound for seeks + the play-loop cutoff. Typically the last
   *  event's `t` from the recording. */
  totalDurationMs: number;
};

export function createReplayClock(
  opts: CreateReplayClockOptions,
): ReplayClock {
  const [currentMs, setCurrentMs] = createSignal(0);
  const [playing, setPlaying] = createSignal(false);
  const subscribers = new Set<(t: number) => void>();

  let rafId: number | null = null;
  let lastWallMs = 0;

  // Internal: single path for position mutation. Clamps + emits.
  const setPosition = (ms: number) => {
    const clamped = Math.max(0, Math.min(ms, opts.totalDurationMs));
    setCurrentMs(clamped);
    for (const fn of subscribers) fn(clamped);
  };

  const stopLoop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const tick = (wallNow: number) => {
    if (!playing()) {
      rafId = null;
      return;
    }
    const delta = wallNow - lastWallMs;
    lastWallMs = wallNow;
    const next = currentMs() + delta;
    if (next >= opts.totalDurationMs) {
      setPosition(opts.totalDurationMs);
      // End of stream: stop advancing. Callers can detect via
      // `playing() === false` + `currentMs() === totalDurationMs`.
      setPlaying(false);
      rafId = null;
      return;
    }
    setPosition(next);
    rafId = requestAnimationFrame(tick);
  };

  return {
    totalDurationMs: opts.totalDurationMs,
    currentMs,
    playing,
    now: () => currentMs(),
    subscribe(fn: (t: number) => void): Disposer {
      subscribers.add(fn);
      return () => {
        subscribers.delete(fn);
      };
    },
    play() {
      if (playing()) return;
      setPlaying(true);
      lastWallMs = performance.now();
      rafId = requestAnimationFrame(tick);
    },
    pause() {
      if (!playing()) return;
      setPlaying(false);
      stopLoop();
    },
    seek(ms: number) {
      setPosition(ms);
    },
    dispose() {
      stopLoop();
      subscribers.clear();
    },
  };
}
