// @ts-check

/** @import { PcmMessage } from "./pcm-message" */

const BATCH_FRAMES = 2048;

/**
 * Forwards mono PCM to the main thread as `{ time, samples }`, where `time` is
 * the AudioContext time of the first sample. Any message in means "stop": the
 * partial batch is flushed, then `null` marks the end.
 */
class PcmCapture extends AudioWorkletProcessor {
  stopped = false;
  samples = new Float32Array(BATCH_FRAMES);
  length = 0;
  time = 0;

  constructor() {
    super();

    this.port.onmessage = () => {
      this.stopped = true;
      this.flush();
      this.post(null);
    };
  }

  /**
   * @param {PcmMessage} message
   * @param {Transferable[]} [transfer]
   */
  post(message, transfer = []) {
    this.port.postMessage(message, transfer);
  }

  reset() {
    this.samples = new Float32Array(BATCH_FRAMES);
    this.length = 0;
    this.time = 0;
  }

  flush() {
    if (this.length === 0) return;

    const samples = this.samples.slice(0, this.length);

    this.post({ time: this.time, samples }, [samples.buffer]);
    this.reset();
  }

  /** @param {Float32Array[][]} inputs */
  process(inputs) {
    if (this.stopped) return false;

    const channel = inputs[0]?.[0];

    // No channel means the source isn't delivering yet.
    if (!channel) return true;
    if (this.length === 0) this.time = currentTime;

    this.samples.set(channel, this.length);
    this.length += channel.length;

    if (this.length + channel.length > BATCH_FRAMES) this.flush();

    return true;
  }
}

registerProcessor("pcm-capture", PcmCapture);
