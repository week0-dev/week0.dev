import { createSignal, onCleanup, type Accessor } from "solid-js";
import type { ReplayEngine } from "@week0/events";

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
 * Wires an <audio> element's lifecycle events into Solid signals, pauses the
 * audio when the engine hits an auto-pause, and exposes play/seek/volume
 * controls. Shared by the Monaco-backed and reading-backed replay hosts.
 */
export function bindAudioToEngine(
  audio: HTMLAudioElement,
  engine: ReplayEngine,
): AudioBindings {
  const [playing, setPlaying] = createSignal(false);
  const [currentMs, setCurrentMs] = createSignal(0);
  const [durationMs, setDurationMs] = createSignal(engine.durationMs());
  const [volume, setVolumeSig] = createSignal(audio.volume);
  const [autoPaused, setAutoPaused] = createSignal(false);

  const engineDuration = engine.durationMs();

  // `timeupdate` only fires ~4 Hz, so the scrubber would stutter if it were
  // our only source. Poll on requestAnimationFrame while playing so the
  // scrubber stays smooth.
  let rafId: number | null = null;
  const pollTime = () => {
    rafId = null;
    setCurrentMs(audio.currentTime * 1000);
    if (!audio.paused) {
      rafId = requestAnimationFrame(pollTime);
    }
  };

  const onTime = () => setCurrentMs(audio.currentTime * 1000);
  const onPlayEv = () => {
    setPlaying(true);
    if (rafId === null) rafId = requestAnimationFrame(pollTime);
  };
  const onPauseEv = () => {
    setPlaying(false);
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    setCurrentMs(audio.currentTime * 1000);
  };
  const onEndedEv = () => {
    setPlaying(false);
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };
  const onDurationChange = () => {
    if (isFinite(audio.duration)) {
      setDurationMs(Math.max(engineDuration, audio.duration * 1000));
    }
  };
  const onVolume = () => setVolumeSig(audio.volume);

  audio.addEventListener("timeupdate", onTime);
  audio.addEventListener("seeking", onTime);
  audio.addEventListener("seeked", onTime);
  audio.addEventListener("play", onPlayEv);
  audio.addEventListener("pause", onPauseEv);
  audio.addEventListener("ended", onEndedEv);
  audio.addEventListener("durationchange", onDurationChange);
  audio.addEventListener("volumechange", onVolume);

  // MediaRecorder's WebM/Opus output doesn't stamp duration into the
  // header — the file is streamed, so the Cues/SegmentInfo never gets a
  // real `Duration` element. Browsers see `audio.duration === Infinity`
  // and refuse to seek. The fix: nudge `currentTime` past the real end
  // of the stream; on the resulting `timeupdate` the browser computes
  // the actual duration and seeks start working.
  //
  // We only run the nudge when we see Infinity (real durations load
  // cleanly). Guard with `onceSettled` so the restore-to-0 seek doesn't
  // itself fire the nudge logic recursively.
  let infinityNudgeDone = false;
  const maybeNudgeInfinityDuration = () => {
    if (infinityNudgeDone) return;
    if (!Number.isFinite(audio.duration)) {
      infinityNudgeDone = true;
      console.log("[replay-audio] nudging Infinity-duration webm", {
        before: audio.duration,
      });
      const onceSettled = () => {
        audio.removeEventListener("timeupdate", onceSettled);
        audio.removeEventListener("durationchange", onceSettled);
        // Restore to 0 so the first `play()` or scrub starts cleanly.
        audio.currentTime = 0;
        console.log("[replay-audio] Infinity nudge settled", {
          duration: audio.duration,
        });
      };
      audio.addEventListener("timeupdate", onceSettled);
      audio.addEventListener("durationchange", onceSettled);
      audio.currentTime = Number.MAX_SAFE_INTEGER;
    }
  };
  if (audio.readyState >= 1) {
    maybeNudgeInfinityDuration();
  } else {
    audio.addEventListener("loadedmetadata", maybeNudgeInfinityDuration, {
      once: true,
    });
  }

  const pauseUnsub = engine.onPauseChange((paused, reason) => {
    const nextAutoPaused = paused && reason === "auto-pause";
    console.log("[replay-audio] onPauseChange", {
      paused,
      reason,
      nextAutoPaused,
      audioPaused: audio.paused,
      audioCurrentTime: audio.currentTime,
    });
    setAutoPaused(nextAutoPaused);
    if (nextAutoPaused) {
      audio.pause();
    }
  });

  onCleanup(() => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    audio.removeEventListener("timeupdate", onTime);
    audio.removeEventListener("seeking", onTime);
    audio.removeEventListener("seeked", onTime);
    audio.removeEventListener("play", onPlayEv);
    audio.removeEventListener("pause", onPauseEv);
    audio.removeEventListener("ended", onEndedEv);
    audio.removeEventListener("durationchange", onDurationChange);
    audio.removeEventListener("volumechange", onVolume);
    pauseUnsub();
    engine.stop();
  });

  return {
    playing,
    currentMs,
    durationMs,
    volume,
    autoPaused,
    play: async () => {
      // A scrub before the audio's metadata loaded (readyState <
      // HAVE_METADATA = 1) is accepted by the engine (events jump
      // instantly) but silently dropped by the <audio> element; the
      // next clock tick after play() would then snap the engine back
      // to audio.currentTime (usually 0). To make the position stick
      // we have to: (1) force a load if metadata isn't there yet, (2)
      // assign currentTime and wait for the `seeked` event to
      // confirm, (3) only then call .play().
      const targetSec = engine.currentMs() / 1000;
      const drift = Math.abs(audio.currentTime - targetSec);
      console.log("[replay-audio] play: entering", {
        engineMs: engine.currentMs(),
        audioMs: audio.currentTime * 1000,
        readyState: audio.readyState,
        driftSec: drift,
      });

      if (drift > 0.05) {
        if (audio.readyState < 1) {
          // Nudge the loader. `preload="auto"` is a hint, not a
          // guarantee — hidden <audio> elements often stay at
          // readyState=0 until the user interacts.
          console.log("[replay-audio] play: forcing audio.load()");
          audio.load();
          try {
            await Promise.race([
              new Promise<void>((resolve, reject) => {
                const onLoaded = () => {
                  cleanup();
                  resolve();
                };
                const onError = () => {
                  cleanup();
                  reject(new Error("audio load failed"));
                };
                const cleanup = () => {
                  audio.removeEventListener("loadedmetadata", onLoaded);
                  audio.removeEventListener("error", onError);
                };
                audio.addEventListener("loadedmetadata", onLoaded);
                audio.addEventListener("error", onError);
              }),
              new Promise<void>((_, reject) =>
                setTimeout(
                  () => reject(new Error("audio load timed out after 10s")),
                  10_000,
                ),
              ),
            ]);
          } catch (err) {
            console.warn(
              "[replay-audio] play: load didn't complete, proceeding anyway",
              err,
            );
          }
          console.log("[replay-audio] play: metadata loaded", {
            audioDuration: audio.duration,
            readyState: audio.readyState,
          });
        }

        // Assign + wait for the `seeked` event. Without this wait,
        // play() can start before the seek takes effect in some
        // browsers (Firefox especially), still landing audio at the
        // pre-seek position.
        const seekTarget = targetSec;
        const seekedPromise = new Promise<void>((resolve) => {
          const onSeeked = () => {
            audio.removeEventListener("seeked", onSeeked);
            resolve();
          };
          audio.addEventListener("seeked", onSeeked);
        });
        audio.currentTime = seekTarget;
        // Race against a short timeout — some browsers coalesce
        // seek-to-current-position into a no-op and never fire
        // `seeked`. 250 ms is long enough for a real seek on cached
        // audio.
        await Promise.race([
          seekedPromise,
          new Promise<void>((resolve) => setTimeout(resolve, 250)),
        ]);
        console.log("[replay-audio] play: seek settled", {
          requested: seekTarget,
          actual: audio.currentTime,
        });
      }

      await audio.play();
    },
    pause: () => {
      audio.pause();
    },
    seek: (ms: number) => {
      const clampedMs = Math.max(0, ms);
      const beforeAudio = audio.currentTime;
      const beforeDuration = audio.duration;
      const beforeReadyState = audio.readyState;
      try {
        audio.currentTime = clampedMs / 1000;
      } catch (err) {
        console.error("[replay-audio] seek: audio.currentTime assignment threw", {
          clampedMs,
          err,
        });
      }
      console.log("[replay-audio] seek", {
        requestedMs: ms,
        clampedMs,
        beforeAudioTimeMs: beforeAudio * 1000,
        afterAudioTimeMs: audio.currentTime * 1000,
        audioDurationS: beforeDuration,
        audioReadyState: beforeReadyState, // 0=HAVE_NOTHING, 4=HAVE_ENOUGH_DATA
        audioPaused: audio.paused,
      });
      // Drive the engine directly rather than relying on the audio
      // element's `seeking`/`seeked` events to propagate through
      // AudioClock. Those events don't fire reliably when the audio
      // hasn't finished loading its metadata, and even when they do,
      // `engine.onClockTick` short-circuits while `engine.paused` is
      // true (after an auto-pause) — but authors in the recorder's
      // edit stage need to scrub past pauses. `engine.seek` is
      // idempotent, so the redundant call once the clock tick
      // arrives is harmless.
      engine.seek(clampedMs);
      setCurrentMs(clampedMs);
    },
    setVolume: (v: number) => {
      audio.volume = Math.max(0, Math.min(1, v));
    },
    resume: () => {
      engine.resume();
      setAutoPaused(false);
    },
  };
}
