import { createSignal, onCleanup, type Accessor } from "solid-js";
import type { ReplayEngine } from "@week0/events";
import type { ReplayClock } from "./ReplayClock";

export type AudioBindings = {
  playing: Accessor<boolean>;
  currentMs: Accessor<number>;
  durationMs: Accessor<number>;
  volume: Accessor<number>;
  autoPaused: Accessor<boolean>;
  play(): Promise<void>;
  pause(): void;
  seek(ms: number): void;
  setVolume(v: number): void;
  resume(): void;
};

/**
 * Wires the audio element + engine around a `ReplayClock` that owns the
 * replay position. See `ReplayClock.ts` for why we don't let the audio
 * element be the clock.
 *
 * Direction of writes:
 *   - `play/pause/seek` → `clock` (the source of truth) → fires the
 *     engine's `Clock.subscribe` callback (= `engine.onClockTick`).
 *   - `play/pause/seek` → `audio.currentTime` / `audio.play()` /
 *     `audio.pause()` as an **advisory** push. If the audio drops a
 *     seek (readyState, broken webm, buffering, whatever), the clock
 *     keeps advancing cleanly — playback just goes silent instead of
 *     snapping backwards.
 *   - `seek()` additionally calls `engine.seek(ms)` **directly** so a
 *     user scrub during an auto-pause still moves the editor to the
 *     scrubbed position (`engine.onClockTick` short-circuits while
 *     paused; the direct call bypasses that guard).
 *
 * Direction of reads:
 *   - `playing` / `currentMs` → `clock` (not audio). Scrubber math
 *     and tab UIs track the clock, not the audio element.
 *   - `durationMs` → `engine.durationMs()` (= last event's `t`).
 *     `audio.duration` is advisory-only and often `Infinity`.
 *   - `volume` → `audio.volume` (still native).
 */
export function bindAudioToEngine(
  audio: HTMLAudioElement,
  engine: ReplayEngine,
  clock: ReplayClock,
): AudioBindings {
  const [volume, setVolumeSig] = createSignal(audio.volume);
  const [autoPaused, setAutoPaused] = createSignal(false);
  // Duration lives on the engine — events are authoritative, and audio's
  // own duration is often Infinity for MediaRecorder WebM (see
  // fix-webm-duration in scripts/upload-local-recordings.ts). We expose
  // it as a signal so stories/tests can mutate the engine's catalog and
  // have the UI update, but it never updates in practice.
  const [durationMs] = createSignal(engine.durationMs());

  const onVolume = () => setVolumeSig(audio.volume);
  audio.addEventListener("volumechange", onVolume);

  // Advisory: whenever the clock position changes (play tick or seek),
  // nudge the <audio> element toward the same spot. Large drift →
  // explicit assignment; small drift (< one frame of audio) → ignore so
  // we don't fight natural audio playback tempo frame-by-frame.
  const AUDIO_SYNC_THRESHOLD_SEC = 0.1;
  const syncAudioUnsub = clock.subscribe((t) => {
    const targetSec = t / 1000;
    if (Math.abs(audio.currentTime - targetSec) > AUDIO_SYNC_THRESHOLD_SEC) {
      try {
        audio.currentTime = targetSec;
      } catch {
        // Assignment can throw if the audio element hit a fatal error
        // (bad src, decode failure). Silent — clock keeps the UI
        // honest.
      }
    }
  });

  // Engine's auto-pause stops the clock too. The clock doesn't know
  // about engine-level pause reasons; this bridge is the one place
  // they meet.
  const pauseUnsub = engine.onPauseChange((paused, reason) => {
    const nextAutoPaused = paused && reason === "auto-pause";
    setAutoPaused(nextAutoPaused);
    if (nextAutoPaused) {
      clock.pause();
      audio.pause();
    }
  });

  if (!Number.isFinite(audio.duration) && audio.readyState >= 1) {
    console.warn(
      "[replay-audio] audio.duration is Infinity — the webm wasn't fixed at record/upload time. Playback is silent but the replay still runs on the clock. Re-record or run `pnpm tsx scripts/upload-local-recordings.ts`.",
    );
  }

  onCleanup(() => {
    audio.removeEventListener("volumechange", onVolume);
    syncAudioUnsub();
    pauseUnsub();
    engine.stop();
  });

  return {
    playing: clock.playing,
    currentMs: clock.currentMs,
    durationMs,
    volume,
    autoPaused,
    play: async () => {
      const t = clock.now() / 1000;
      console.log("[replay-controller] play", {
        clockMs: clock.now(),
        audioMs: audio.currentTime * 1000,
        audioReadyState: audio.readyState,
        audioDurationS: audio.duration,
      });
      // If audio drifted from the clock while paused, snap it before
      // we start playback — the clock is authoritative.
      if (Math.abs(audio.currentTime - t) > 0.05) {
        audio.currentTime = t;
      }
      clock.play();
      try {
        await audio.play();
      } catch (err) {
        console.warn("[replay-audio] audio.play() rejected", err);
      }
    },
    pause: () => {
      console.log("[replay-controller] pause", {
        clockMs: clock.now(),
        audioMs: audio.currentTime * 1000,
      });
      clock.pause();
      audio.pause();
    },
    seek: (ms: number) => {
      const before = {
        clockMs: clock.now(),
        engineMs: engine.currentMs(),
        audioMs: audio.currentTime * 1000,
        playing: clock.playing(),
      };
      clock.seek(ms);
      engine.seek(ms);
      const after = {
        clockMs: clock.now(),
        engineMs: engine.currentMs(),
        audioMs: audio.currentTime * 1000,
      };
      console.log("[replay-controller] seek", {
        requestedMs: ms,
        before,
        after,
        clockMoved: Math.round(after.clockMs - before.clockMs),
        engineMoved: Math.round(after.engineMs - before.engineMs),
        audioMoved: Math.round(after.audioMs - before.audioMs),
      });
    },
    setVolume: (v: number) => {
      audio.volume = Math.max(0, Math.min(1, v));
    },
    resume: () => {
      engine.resume();
      setAutoPaused(false);
      // Note: don't auto-resume the clock here — the user might have
      // clicked Continue intending to seek first. `play()` resumes
      // the clock; `resume()` only clears the engine-level auto-pause
      // flag.
    },
  };
}
