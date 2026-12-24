// The AudioWorkletGlobalScope members `pcm-worklet.js` uses; TypeScript's DOM
// lib leaves them out.

declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

declare const currentTime: number;

declare function registerProcessor(
  name: string,
  processor: new () => AudioWorkletProcessor & {
    process(inputs: Float32Array[][]): boolean;
  },
): void;
