import { createEffect, onCleanup, type Accessor } from "solid-js";
import type { ReplayController } from "@week0/replay";

export type ReplayProgressPersistHandle = {
  /** Remove the saved scrub position for the current lesson/recording.
   *  No-op when either id is missing. Used by ReplayControls' "Reset to
   *  start" button so recoverable errors don't re-trip on the next
   *  page load. */
  clear: () => void;
};

export type ReplayProgressPersistOptions = {
  controller: Accessor<ReplayController | undefined>;
  lessonId: Accessor<string | undefined>;
  recordingId: Accessor<string | undefined>;
  /** Minimum interval between localStorage writes while playing.
   *  Default 1500ms - low enough that a short page close rarely loses
   *  more than a second of progress, high enough to avoid thrashing
   *  localStorage at 60Hz. */
  saveIntervalMs?: number;
};

function storageKey(lessonId: string, recordingId: string): string {
  return `lesson-progress:${lessonId}:${recordingId}`;
}

function readStored(key: string): number | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch {
    return null;
  }
}

function writeStored(key: string, ms: number): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key, String(Math.max(0, Math.floor(ms))));
  } catch {
    // quota / private mode - drop silently
  }
}

function clearStored(key: string): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * Persist and restore replay scrub position to localStorage, keyed by
 * `lesson-progress:<lessonId>:<recordingId>`. Restores on first paint
 * once the controller + duration are both ready; saves on a throttle
 * while playing, on pause, and on unmount.
 *
 * No-op when either id is missing (e.g. the record.tsx preview which
 * has no lesson context), so callers can always call this hook and
 * only the lesson route is responsible for threading the ids through.
 */
export function createReplayProgressPersist(
  opts: ReplayProgressPersistOptions,
): ReplayProgressPersistHandle {
  const saveIntervalMs = opts.saveIntervalMs ?? 1500;
  let restored = false;
  let lastKey: string | null = null;

  const currentKey = (): string | null => {
    const l = opts.lessonId();
    const r = opts.recordingId();
    if (!l || !r) return null;
    return storageKey(l, r);
  };

  // Restore: wait until controller is bound AND duration is non-zero
  // AND the state has settled (not still loading / errored from a
  // mid-boot seek). Re-arm if the key changes (lesson/recording swap).
  createEffect(() => {
    const c = opts.controller();
    const k = currentKey();
    if (k !== lastKey) {
      restored = false;
      lastKey = k;
    }
    if (!c || !k || restored) return;
    if (c.durationMs() <= 0) return;
    // Don't seek while the adapter is still buffering/fetching
    // metadata - writing currentTime before the element is seekable
    // throws InvalidStateError in Chrome and poisons the adapter.
    // Waiting for `paused` or `auto-paused` (the two stable idle
    // states post-mount) avoids that race. "loading" / "error" /
    // "playing" / "ended" all re-fire the effect when they change.
    const kind = c.state().kind;
    if (kind !== "paused" && kind !== "auto-paused") return;
    restored = true;
    const stored = readStored(k);
    if (stored == null || stored <= 0) return;
    const clamped = Math.min(stored, c.durationMs());
    c.seek(clamped);
  });

  // Save: react to playback state transitions. While playing, run a
  // low-rate interval; on pause/auto-pause, save immediately so a tab
  // close within milliseconds of a pause doesn't lose the position;
  // on ended, clear so the next visit starts fresh.
  createEffect(() => {
    const c = opts.controller();
    if (!c) return;
    const kind = c.state().kind;
    const k = currentKey();
    if (!k) return;

    if (kind === "playing") {
      const id = setInterval(() => {
        const curr = opts.controller()?.currentMs();
        if (curr != null) writeStored(k, curr);
      }, saveIntervalMs);
      onCleanup(() => clearInterval(id));
    } else if (kind === "paused" || kind === "auto-paused") {
      writeStored(k, c.currentMs());
    } else if (kind === "ended") {
      clearStored(k);
    }
  });

  // Last-ditch save on unmount so a route change doesn't drop the
  // final second between the last interval tick and the pause.
  onCleanup(() => {
    const c = opts.controller();
    const k = currentKey();
    if (!c || !k) return;
    if (c.state().kind === "ended") return;
    writeStored(k, c.currentMs());
  });

  return {
    clear: () => {
      const k = currentKey();
      if (k) clearStored(k);
      // Suppress the save-on-pause side-effect that would immediately
      // write the current position back over the clear. The caller is
      // about to seek(0), which flips state through paused and would
      // otherwise persist "0" - which is fine! - but if the user then
      // seeks before unmount, the next save would re-persist that new
      // position. That's the desired behavior, not a bug. We just
      // explicitly drop stored for the current key here.
    },
  };
}
