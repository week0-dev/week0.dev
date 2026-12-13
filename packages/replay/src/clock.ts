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
 *     drop `audio.currentTime` assignments made before the file loads.
 *   - Audio element stalls on buffering, loses seeks on readyState
 *     transitions, and `timeupdate` fires at ~4 Hz — too stuttery for
 *     a scrubber.
 *
 * The clock is a plain Solid signal that advances via
 * `requestAnimationFrame` when playing. Audio and engine are downstream
 * consumers; the controller (not the clock) composes their state into
 * the user-visible PlaybackState FSM.
 *
 * Implements `Clock` so `ReplayEngine` can `subscribe` to tick events.
 */
export type ReplayClock = Clock & {
  readonly currentMs: Accessor<number>;
  readonly playing: Accessor<boolean>;
  readonly totalDurationMs: number;
  play(): void;
  pause(): void;
  seek(ms: number): void;
  dispose(): void;
};

export type CreateReplayClockOptions = {
  totalDurationMs: number;
};

export function createReplayClock(opts: CreateReplayClockOptions): ReplayClock {
  const [currentMs, setCurrentMs] = createSignal(0);
  const [playing, setPlaying] = createSignal(false);
  const subscribers = new Set<(t: number) => void>();

  let rafId: number | null = null;
  let lastWallMs = 0;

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
