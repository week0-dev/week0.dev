/** What `pcm-worklet.js` posts; `null` follows the last batch. */
export type PcmMessage = {
  time: number;
  samples: Float32Array<ArrayBuffer>;
} | null;
