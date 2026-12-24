import {
  createEffect,
  createSignal,
  on,
  onCleanup,
  onMount,
  type Accessor,
} from "solid-js";

/**
 * Fetch an audio url, decode it, and expose peak samples (0..1) for a
 * waveform preview. `targetBins` is the number of output samples - the
 * waveform is re-downsampled on canvas resize so it stays sharp.
 *
 * Returns `null` while decoding or on failure; the timeline still
 * renders the event bars + playhead without a waveform band.
 */
export function useWaveform(
  audioUrl: () => string | null,
  targetBins: () => number,
): Accessor<Float32Array | null> {
  const [peaks, setPeaks] = createSignal<Float32Array | null>(null);
  let currentBuffer: AudioBuffer | null = null;
  let aborted = false;

  const resample = (bins: number) => {
    const buf = currentBuffer;
    if (!buf) return;
    const count = Math.max(1, Math.floor(bins));
    const data = buf.getChannelData(0);
    const samplesPerBin = Math.max(1, Math.floor(data.length / count));
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const start = i * samplesPerBin;
      const end = Math.min(data.length, start + samplesPerBin);
      let peak = 0;
      for (let j = start; j < end; j++) {
        const v = Math.abs(data[j]!);
        if (v > peak) peak = v;
      }
      out[i] = peak;
    }
    setPeaks(out);
  };

  onMount(() => {
    const url = audioUrl();
    if (!url) return;
    const AudioCtor =
      (window as unknown as { AudioContext?: typeof AudioContext })
        .AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    (async () => {
      try {
        const res = await fetch(url);
        if (aborted) return;
        const bytes = await res.arrayBuffer();
        if (aborted) return;
        const buffer = await ctx.decodeAudioData(bytes);
        if (aborted) return;
        currentBuffer = buffer;
        resample(targetBins());
      } catch {
        // Silent - timeline renders without waveform band.
      } finally {
        if (ctx.state !== "closed") {
          void ctx.close().catch(() => {});
        }
      }
    })();
    onCleanup(() => {
      aborted = true;
      if (ctx.state !== "closed") {
        void ctx.close().catch(() => {});
      }
    });
  });

  createEffect(
    on(targetBins, (bins) => {
      if (currentBuffer) resample(bins);
    }),
  );

  return peaks;
}
