import {
  AudioSample,
  AudioSampleSource,
  BufferTarget,
  Mp4OutputFormat,
  Output,
  Quality,
  canEncodeAudio,
} from "mediabunny";
import { recordingMimeConfiguration } from "../codec";

/** Rates every AAC encoder we use accepts; anything else is resampled. */
const AAC_SAMPLE_RATES = [44_100, 48_000];

export type AacRecorder = {
  /** Queue mono PCM. `timestamp` is in seconds from the recording's start. */
  add(samples: Float32Array<ArrayBuffer>, timestamp: number): void;
  /** Encode what's queued and resolve with the finished file. */
  finish(): Promise<Blob>;
  cancel(): void;
};

/**
 * Make sure Mediabunny can encode AAC, fetching the ~1 MB WASM encoder only
 * when the browser has no native one (Firefox, Chromium on Linux). Call this
 * before recording starts, so a failed download can't cost anyone a take.
 */
export async function ensureAacEncoder(): Promise<void> {
  if (await canEncodeAudio("aac")) return;
  const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
  registerAacEncoder();
}

/** Encode live PCM to an AAC MP4 with its duration and seek table up front. */
export async function createAacRecorder(
  sampleRate: number,
): Promise<AacRecorder> {
  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target,
  });
  const source = new AudioSampleSource({
    codec: "aac",
    quality: new Quality({ bitrate: 96_000 }),
    transform: AAC_SAMPLE_RATES.includes(sampleRate)
      ? undefined
      : { sampleRate: 48_000 },
  });
  output.addAudioTrack(source);
  await output.start();

  // Chained so samples never drop, even if the encoder falls behind.
  let queue = Promise.resolve();
  let failure: { error: unknown } | null = null;

  return {
    add(samples, timestamp) {
      queue = queue.then(async () => {
        if (failure) return;
        const sample = new AudioSample({
          data: samples,
          format: "f32",
          numberOfChannels: 1,
          sampleRate,
          timestamp,
        });
        try {
          await source.add(sample);
        } catch (error) {
          failure = { error };
        } finally {
          sample.close();
        }
      });
    },
    async finish() {
      await queue;
      if (failure) {
        await output.cancel();
        throw failure.error;
      }
      await output.finalize();
      if (!target.buffer) throw new Error("AAC encoding produced no output");
      return new Blob([target.buffer], {
        type: recordingMimeConfiguration().storageMime,
      });
    },
    cancel() {
      void output.cancel();
    },
  };
}
