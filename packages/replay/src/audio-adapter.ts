import { createSignal } from "solid-js";
import type { AdapterStatus, HTMLAudioAdapter, Disposer } from "./types";
import { replayTrace } from "./trace";

const SEEK_TIMEOUT_MS = 1500;
const HAVE_METADATA = 1;

/**
 * HTMLAudio adapter. One seek per intent; writes to `audio.currentTime` only
 * once per request and never again until the browser fires `seeked`. Repeated
 * `seek()` calls while a write is in flight coalesce onto the newest target.
 * Fixes the Firefox regression where RAF-driven `currentTime` writes starved
 * the `seeked` event and the element thrashed.
 */
export function createHTMLAudioAdapter(): HTMLAudioAdapter {
  const [status, setStatusRaw] = createSignal<AdapterStatus>({ kind: "idle" });
  const [volume, setVolumeSig] = createSignal(1);
  const [durationMs, setDurationMs] = createSignal(0);
  const statusSubs = new Set<(s: AdapterStatus) => void>();
  const endedSubs = new Set<() => void>();

  const readDurationMs = (a: HTMLAudioElement): number => {
    const d = a.duration;
    if (!Number.isFinite(d) || d <= 0) return 0;
    return Math.round(d * 1000);
  };

  // `audio.play()` rejects with AbortError whenever a pause (which we
  // issue before every seek) interrupts an in-flight play promise.
  // That's normal and self-healing - we don't want to flip the
  // adapter into `error` state for it. Only decode / autoplay failures
  // (`NotAllowedError`, `NotSupportedError`) are worth surfacing; all
  // other DOMExceptions bubble to `error` on the catchall.
  const isBenignPlayRejection = (err: unknown): boolean => {
    const name = (err as { name?: string })?.name;
    return name === "AbortError";
  };

  const mediaErrorLabel = (code: number | undefined): string | null => {
    switch (code) {
      case 1:
        return "MEDIA_ERR_ABORTED: playback was aborted";
      case 2:
        return "MEDIA_ERR_NETWORK: network error while fetching the audio";
      case 3:
        return "MEDIA_ERR_DECODE: audio could not be decoded";
      case 4:
        return "MEDIA_ERR_SRC_NOT_SUPPORTED: audio format not supported by this browser";
      default:
        return null;
    }
  };

  const describeError = (err: unknown, fallback: string): string => {
    const name = (err as { name?: string })?.name;
    const msg = (err as { message?: string })?.message;
    const parts = [name, msg].filter((s): s is string => Boolean(s));
    return parts.length > 0 ? parts.join(": ") : fallback;
  };

  const setStatus = (s: AdapterStatus) => {
    setStatusRaw(s);
    for (const cb of statusSubs) cb(s);
  };

  let audio: HTMLAudioElement | null = null;
  let pendingTargetMs: number | null = null;
  let inflightTargetMs: number | null = null;
  let inflightTimer: ReturnType<typeof setTimeout> | null = null;
  let wantsPlaying = false;

  const toSec = (ms: number) => ms / 1000;
  const toMs = (sec: number) => Math.round(sec * 1000);

  const clearInflight = () => {
    inflightTargetMs = null;
    if (inflightTimer !== null) {
      clearTimeout(inflightTimer);
      inflightTimer = null;
    }
  };

  const issueSeek = () => {
    if (!audio) return;
    if (pendingTargetMs === null) return;
    if (inflightTargetMs !== null) return;

    const target = pendingTargetMs;
    pendingTargetMs = null;

    if (audio.readyState < HAVE_METADATA) {
      pendingTargetMs = target;
      setStatus({ kind: "waiting" });
      replayTrace("adapter: seek deferred until loadedmetadata", { target });
      return;
    }

    // Explicitly pause before issuing the seek. Without this, Chrome
    // keeps producing audio until the seek lands - so the UI shows
    // `loading("seeking")` while the user is still hearing the old
    // position. `onSeeked` resumes playback if `wantsPlaying` is set.
    const wasPlaying = !audio.paused;
    if (wasPlaying) audio.pause();

    try {
      audio.currentTime = toSec(target);
    } catch (err) {
      const message = describeError(err, "audio.currentTime write threw");
      console.error("[replay] audio.currentTime write threw", {
        targetMs: target,
        readyState: audio.readyState,
        err,
      });
      setStatus({ kind: "error", message });
      return;
    }

    inflightTargetMs = target;
    setStatus({ kind: "seeking" });
    replayTrace("adapter: seek issued", { target, wasPlaying });

    inflightTimer = setTimeout(() => {
      replayTrace("adapter: seek timeout - clearing inflight", {
        target: inflightTargetMs,
      });
      clearInflight();
      setStatus({ kind: "ready" });
      if (pendingTargetMs !== null) issueSeek();
    }, SEEK_TIMEOUT_MS);
  };

  const onSeeked = () => {
    if (!audio) return;
    clearInflight();
    if (
      pendingTargetMs !== null &&
      Math.abs(pendingTargetMs - toMs(audio.currentTime)) > 1
    ) {
      issueSeek();
      return;
    }
    pendingTargetMs = null;
    setStatus({ kind: "ready" });
    if (wantsPlaying && audio.paused) {
      void audio.play().catch((err) => {
        // Auto-resume path - browser might AbortError us from any
        // interleaved pause/play race. Trust the next adapter event
        // (canplay / seeked / error) to recover; don't surface a
        // transient rejection here.
        replayTrace("adapter: audio.play() rejected after seeked", err);
      });
    }
  };

  const onWaiting = () => setStatus({ kind: "waiting" });
  const onStalled = () => setStatus({ kind: "waiting" });

  const onCanPlay = () => {
    if (inflightTargetMs !== null) return;
    setStatus({ kind: "ready" });
    if (audio && wantsPlaying && audio.paused) {
      void audio.play().catch((err) => {
        // See the onSeeked note - auto-resume rejections are routine
        // (pause-before-seek interrupts play); don't surface them.
        replayTrace("adapter: audio.play() rejected on canplay", err);
      });
    }
  };

  const onLoadedMetadata = () => {
    if (audio) setDurationMs(readDurationMs(audio));
    if (pendingTargetMs !== null && inflightTargetMs === null) {
      issueSeek();
    } else {
      setStatus({ kind: "ready" });
    }
  };

  const onError = () => {
    // `audio.error.message` is empty on most browsers; `code` is the
    // real signal (MEDIA_ERR_* 1-4). Compose a human-readable string
    // so the UI modal shows actual info, not an empty quote.
    const err = audio?.error;
    const codeLabel = err ? mediaErrorLabel(err.code) : null;
    const message =
      [codeLabel, err?.message].filter((s) => s && s.length > 0).join(" - ") ||
      "audio element error";
    console.error("[replay] <audio> element error", {
      code: err?.code,
      message: err?.message,
      error: err,
    });
    setStatus({ kind: "error", message });
    clearInflight();
    pendingTargetMs = null;
  };

  const onVolume = () => {
    if (audio) setVolumeSig(audio.volume);
  };

  const onDurationChange = () => {
    if (audio) setDurationMs(readDurationMs(audio));
  };

  const onEnded = () => {
    wantsPlaying = false;
    for (const cb of endedSubs) cb();
  };

  const listeners: Array<[string, EventListener]> = [
    ["seeked", onSeeked],
    ["waiting", onWaiting],
    ["stalled", onStalled],
    ["canplay", onCanPlay],
    ["canplaythrough", onCanPlay],
    ["loadedmetadata", onLoadedMetadata],
    ["durationchange", onDurationChange],
    ["ended", onEnded],
    ["error", onError],
    ["volumechange", onVolume],
  ];

  const unbind = () => {
    if (!audio) return;
    for (const [type, handler] of listeners) {
      audio.removeEventListener(type, handler);
    }
    clearInflight();
    pendingTargetMs = null;
    wantsPlaying = false;
    audio = null;
    setDurationMs(0);
    setStatus({ kind: "idle" });
  };

  const bind = (a: HTMLAudioElement) => {
    if (audio) unbind();
    audio = a;
    setVolumeSig(a.volume);
    setDurationMs(readDurationMs(a));
    for (const [type, handler] of listeners) {
      a.addEventListener(type, handler);
    }
    setStatus(
      a.readyState >= HAVE_METADATA ? { kind: "ready" } : { kind: "idle" },
    );
  };

  return {
    status,
    volume,
    durationMs,
    bind,
    unbind,
    async play() {
      if (!audio) return;
      wantsPlaying = true;
      if (inflightTargetMs !== null) return;
      try {
        await audio.play();
      } catch (err) {
        // Mobile browsers (Android Chrome especially) can reject
        // audio.play() even inside a user gesture - autoplay policy,
        // decode failure. Surface those as an adapter error so the
        // controller FSM transitions out of "playing" instead of
        // leaving the UI advancing silently. AbortError is the
        // routine "pause interrupted play" path - our own seek flow
        // triggers it constantly - and must not poison state.
        if (!isBenignPlayRejection(err)) {
          const message = describeError(err, "audio.play() rejected");
          console.error("[replay] audio.play() rejected", err);
          setStatus({ kind: "error", message });
        } else {
          replayTrace("adapter: audio.play() rejected (AbortError)", err);
        }
      }
    },
    pause() {
      if (!audio) return;
      wantsPlaying = false;
      audio.pause();
    },
    seek(ms) {
      if (!audio) return;
      if (status().kind === "error") return;
      pendingTargetMs = ms;
      if (inflightTargetMs !== null) return;
      issueSeek();
    },
    setVolume(v) {
      if (!audio) return;
      audio.volume = Math.max(0, Math.min(1, v));
    },
    positionMs() {
      if (!audio) return 0;
      return toMs(audio.currentTime);
    },
    onStatusChange(cb): Disposer {
      statusSubs.add(cb);
      return () => {
        statusSubs.delete(cb);
      };
    },
    onEnded(cb): Disposer {
      endedSubs.add(cb);
      return () => {
        endedSubs.delete(cb);
      };
    },
  };
}
