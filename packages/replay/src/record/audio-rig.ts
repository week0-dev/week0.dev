import type { EventDispatcher } from "@week0/events";
import { createAacRecorder, ensureAacEncoder } from "./mp4";
import type { PcmMessage } from "./pcm-message";

export type RecorderRig = {
  /** Stop recording, resolve with the finished file. */
  stop(): Promise<AudioRecording | null>;
  /** Abort without producing a blob (used in onCleanup). */
  abort(): void;
};

export type AudioRecording = {
  blob: Blob;
  /** Recorded length in ms, measured on the shared AudioContext clock from
   *  the first captured sample to stop. This is the source of truth for the
   *  recording's duration - event timestamps only go up to the last event,
   *  which may be well before recording stopped. */
  durationMs: number;
};

/**
 * Wire mic → AudioContext → PCM worklet → AAC encoder so that
 * `audioCtx.currentTime` is the single clock shared with all event producers.
 * The dispatcher's `setClock` is pinned to the context time of the first
 * captured sample, which aligns event timestamps with the recorded audio's
 * playback timeline.
 *
 * MediaRecorder isn't used because most browsers can't record AAC with it.
 */
export async function startAudioRig(
  dispatcher: EventDispatcher,
): Promise<RecorderRig> {
  await ensureAacEncoder();
  const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const audioCtx = new AudioContext();
  const release = () => {
    micStream.getTracks().forEach((t) => t.stop());
    void audioCtx.close();
  };

  try {
    if (audioCtx.state === "suspended") await audioCtx.resume();

    await audioCtx.audioWorklet.addModule(
      new URL("./pcm-worklet.js", import.meta.url),
    );

    const recorder = await createAacRecorder(audioCtx.sampleRate);
    const source = audioCtx.createMediaStreamSource(micStream);
    const capture = new AudioWorkletNode(audioCtx, "pcm-capture", {
      channelCount: 1,
      channelCountMode: "explicit",
    });

    let t0Audio: number | null = null;
    let onStarted!: (t0: number) => void;
    let onDrained!: () => void;

    const started = new Promise<number>((resolve) => (onStarted = resolve));
    const drained = new Promise<void>((resolve) => (onDrained = resolve));

    capture.port.onmessage = ({ data }: MessageEvent<PcmMessage>) => {
      if (!data) {
        onDrained();
        return;
      }

      if (t0Audio === null) {
        t0Audio = data.time;
        onStarted(data.time);
      }

      recorder.add(data.samples, data.time - t0Audio);
    };

    source.connect(capture);
    capture.connect(audioCtx.destination);

    const t0 = await started;
    const elapsedMs = () => Math.round((audioCtx.currentTime - t0) * 1000);

    dispatcher.setClock(elapsedMs);

    let finished = false;
    const teardown = () => {
      finished = true;
      dispatcher.setClock(null);
      release();
    };

    return {
      async stop(): Promise<AudioRecording | null> {
        if (finished) return null;
        finished = true;
        // Read before teardown: closing the context freezes currentTime.
        const durationMs = elapsedMs();
        capture.port.postMessage("stop");
        await drained;
        teardown();
        return { blob: await recorder.finish(), durationMs };
      },
      abort() {
        if (finished) return;
        teardown();
        recorder.cancel();
      },
    };
  } catch (err) {
    release();
    throw err;
  }
}
