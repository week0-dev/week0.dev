import type { Accessor } from "solid-js";

/**
 * Adapter-level FSM. Reflects the raw <audio> element's state, not what
 * the user sees. The controller composes this into `PlaybackState`.
 */
export type AdapterStatus =
  | { kind: "idle" }
  | { kind: "ready" }
  | { kind: "seeking" }
  | { kind: "waiting" }
  | { kind: "error"; message: string };

/**
 * User-visible playback FSM. Every UI surface reads from this one signal.
 * See the plan file for the full transition table.
 */
export type PlaybackState =
  | { kind: "paused" }
  | { kind: "playing" }
  | { kind: "loading"; reason: "seeking" | "buffering" }
  | { kind: "auto-paused"; resumeOn: "edit" | "button" | undefined }
  | { kind: "ended" }
  | { kind: "error"; message: string };

export type AutoPauseResumeMode = "edit" | "button" | undefined;

export type Disposer = () => void;

export interface HTMLAudioAdapter {
  readonly status: Accessor<AdapterStatus>;
  readonly volume: Accessor<number>;
  /** Live audio duration in ms. 0 until the element reports a finite
   *  `audio.duration` via `loadedmetadata` / `durationchange`. */
  readonly durationMs: Accessor<number>;
  bind(audio: HTMLAudioElement): void;
  unbind(): void;
  play(): Promise<void>;
  pause(): void;
  /** One intent → one eventual write. Repeat calls before `seeked` coalesce
   *  onto the newest target. */
  seek(ms: number): void;
  setVolume(v: number): void;
  /** Adapter-internal position. Controller uses it for stall detection;
   *  UI must read the clock, not this. */
  positionMs(): number;
  /** Fires synchronously on every adapter status transition. Controller
   *  uses this instead of a reactive effect so FSM transitions are
   *  deterministic (no Solid scheduler coupling). */
  onStatusChange(cb: (status: AdapterStatus) => void): Disposer;
  /** Fires when the audio element reports `ended` - i.e. playback
   *  reached the end of the actual audio buffer. This is the
   *  authoritative "recording over" signal; event timestamps only tell
   *  us when events end, which may be earlier than the audio. */
  onEnded(cb: () => void): Disposer;
}
