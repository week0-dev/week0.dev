import { onCleanup, type Accessor } from "solid-js";
import type { Monaco } from "@monaco-editor/loader";
import type * as monacoEditor from "monaco-editor";
import { NullFileSink, ReplayEngine, type ReplayEvent } from "@week0/events";
import { createReplayClock } from "./ReplayClock";
import { MonacoFileSink } from "./MonacoFileSink";
import { bindAudioToEngine } from "./audio-plumbing";

/**
 * Audio-only playback surface. Wire + Reading hosts return this directly;
 * the Code host returns the editor-aware extension below. Keeping this
 * split means `ReplayControls` and other consumers that only care about
 * play/pause/seek don't inherit a `attachEditor` method that would be a
 * no-op in their world.
 */
export type ReplayController = {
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
 * ReplayController returned by `createReplayHost`. Adds the ability to
 * attach / detach a Monaco editor so the host can run audio-only (play
 * button works immediately) and bind the editor later when its tab
 * actually mounts.
 */
export type CodeReplayController = ReplayController & {
  /**
   * Attach a Monaco editor. The engine swaps its sink to a
   * MonacoFileSink and replays every event from t=0 into the new editor
   * instance, catching up to the current clock. Idempotent — each call
   * swaps to the most recent editor.
   */
  attachEditor(
    monaco: Monaco,
    editor: monacoEditor.editor.IStandaloneCodeEditor,
  ): void;
  /**
   * Restore a NullFileSink. Call when a bound editor unmounts so the
   * engine stops pushing operations into a torn-down Monaco instance.
   * Audio playback continues unchanged.
   */
  detachEditor(): void;
};

/**
 * Create a replay host bound to an `<audio>` element. Monaco is optional —
 * when omitted the engine runs against a NullFileSink and the audio side
 * of the controller (play / pause / seek / volume) is immediately usable.
 * Call `controller.attachEditor(monaco, editor)` later to swap in a real
 * sink; the engine replays up to the current time into the newly-attached
 * editor.
 */
export function createReplayHost(params: {
  events: readonly ReplayEvent[];
  audio: HTMLAudioElement;
  monaco?: Monaco;
  editor?: monacoEditor.editor.IStandaloneCodeEditor;
}): CodeReplayController {
  const { events, audio } = params;
  const initialSink: MonacoFileSink | NullFileSink =
    params.monaco && params.editor
      ? new MonacoFileSink(params.monaco, params.editor)
      : new NullFileSink();
  // Duration = last event's `t`. Prefer events over `audio.duration`
  // because MediaRecorder WebM often reports `Infinity` until the
  // whole file is scanned (see `fix-webm-duration` in
  // scripts/upload-local-recordings.ts).
  const totalDurationMs = events.length > 0 ? events[events.length - 1].t : 0;
  const clock = createReplayClock({ totalDurationMs });
  onCleanup(() => clock.dispose());
  const engine = new ReplayEngine({ events, sink: initialSink, clock });
  const base = bindAudioToEngine(audio, engine, clock);
  return {
    ...base,
    attachEditor(monaco, editor) {
      engine.swapSink(new MonacoFileSink(monaco, editor));
    },
    detachEditor() {
      engine.swapSink(new NullFileSink());
    },
  };
}
