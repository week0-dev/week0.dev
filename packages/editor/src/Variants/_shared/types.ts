import type { ReplayEvent } from "@week0/events";

/** Snapshot of a recording session's replayable events + audio URL. Passed
 * in by lesson routes that want the replay editor pane rendered. */
export type RecordingPlayback = {
  events: readonly ReplayEvent[];
  audioUrl: string;
  metadata?: Record<string, unknown>;
};
