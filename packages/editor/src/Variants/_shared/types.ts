import type { ReplayEvent } from "@week0/events";

/** Snapshot of a recording session's replayable events + audio URL. Passed
 * in by lesson routes that want the replay editor pane rendered. */
export type RecordingPlayback = {
  events: readonly ReplayEvent[];
  audioUrl: string;
  metadata?: Record<string, unknown>;
  /** Lesson slug path (e.g. "01-foo/02-bar/03-baz"). Together with
   *  `recordingId` keys the per-lesson scrub-position in localStorage. */
  lessonId?: string;
  /** SHA256 id the recording is stored under in R2. */
  recordingId?: string;
};
