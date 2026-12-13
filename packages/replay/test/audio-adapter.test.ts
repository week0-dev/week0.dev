import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHTMLAudioAdapter } from "../src/audio-adapter";

class FakeAudio extends EventTarget {
  currentTime = 0;
  readyState = 2; // HAVE_CURRENT_DATA — default for tests
  duration = 60;
  paused = true;
  volume = 1;
  error: { message: string } | null = null;

  playCalls = 0;
  pauseCalls = 0;

  play = vi.fn(async () => {
    this.playCalls++;
    this.paused = false;
  });

  pause = vi.fn(() => {
    this.pauseCalls++;
    this.paused = true;
  });

  fire(type: string) {
    this.dispatchEvent(new Event(type));
  }
}

function makeAdapter() {
  const adapter = createHTMLAudioAdapter();
  const audio = new FakeAudio();
  adapter.bind(audio as unknown as HTMLAudioElement);
  return { adapter, audio };
}

describe("HTMLAudioAdapter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes currentTime once per seek intent", () => {
    const { adapter, audio } = makeAdapter();
    adapter.seek(1000);
    expect(audio.currentTime).toBe(1);
    expect(adapter.status().kind).toBe("seeking");
  });

  it("coalesces repeated seeks while one is in flight", () => {
    const { adapter, audio } = makeAdapter();
    adapter.seek(1000);
    expect(audio.currentTime).toBe(1);

    adapter.seek(2000);
    adapter.seek(3000);
    // Writes must be held until seeked fires.
    expect(audio.currentTime).toBe(1);

    audio.fire("seeked");
    // Drained to the newest pending target.
    expect(audio.currentTime).toBe(3);
  });

  it("transitions to ready after seeked when no pending target remains", () => {
    const { adapter, audio } = makeAdapter();
    adapter.seek(500);
    audio.currentTime = 0.5;
    audio.fire("seeked");
    expect(adapter.status().kind).toBe("ready");
  });

  it("defers seek when readyState < HAVE_METADATA, drains on loadedmetadata", () => {
    const adapter = createHTMLAudioAdapter();
    const audio = new FakeAudio();
    audio.readyState = 0;
    adapter.bind(audio as unknown as HTMLAudioElement);

    adapter.seek(1500);
    expect(audio.currentTime).toBe(0);
    expect(adapter.status().kind).toBe("waiting");

    audio.readyState = 1;
    audio.fire("loadedmetadata");
    expect(audio.currentTime).toBe(1.5);
    expect(adapter.status().kind).toBe("seeking");
  });

  it("surfaces waiting status on element waiting/stalled events", () => {
    const { adapter, audio } = makeAdapter();
    audio.fire("waiting");
    expect(adapter.status().kind).toBe("waiting");

    audio.fire("canplay");
    expect(adapter.status().kind).toBe("ready");

    audio.fire("stalled");
    expect(adapter.status().kind).toBe("waiting");
  });

  it("resumes playback automatically after seeked when wantsPlaying is set", async () => {
    const { adapter, audio } = makeAdapter();
    await adapter.play();
    expect(audio.playCalls).toBe(1);

    audio.paused = true; // simulate browser pausing to seek
    adapter.seek(2000);
    expect(audio.playCalls).toBe(1);

    audio.currentTime = 2;
    audio.fire("seeked");
    // Microtask flush for the .catch chain.
    await Promise.resolve();
    expect(audio.playCalls).toBe(2);
  });

  it("holds play() until inflight seek resolves", async () => {
    const { adapter, audio } = makeAdapter();
    adapter.seek(1000);
    await adapter.play();
    // play() is intent-only while seek is inflight.
    expect(audio.playCalls).toBe(0);

    audio.currentTime = 1;
    audio.fire("seeked");
    await Promise.resolve();
    expect(audio.playCalls).toBe(1);
  });

  it("safety timeout clears inflight when seeked never fires", () => {
    const { adapter, audio } = makeAdapter();
    adapter.seek(1000);
    expect(adapter.status().kind).toBe("seeking");

    vi.advanceTimersByTime(1600);
    expect(adapter.status().kind).toBe("ready");

    // A new seek after timeout should work normally.
    adapter.seek(2000);
    expect(audio.currentTime).toBe(2);
  });

  it("goes to error state on element error and no-ops further seeks", () => {
    const { adapter, audio } = makeAdapter();
    audio.error = { message: "decode failed" };
    audio.fire("error");
    expect(adapter.status().kind).toBe("error");

    adapter.seek(1000);
    expect(audio.currentTime).toBe(0);
  });

  it("unbind removes listeners and resets state", () => {
    const { adapter, audio } = makeAdapter();
    adapter.seek(1000);
    adapter.unbind();

    // Firing events after unbind must not change status.
    audio.fire("seeked");
    expect(adapter.status().kind).toBe("idle");
  });

  it("tracks volume changes from the element", () => {
    const { adapter, audio } = makeAdapter();
    audio.volume = 0.5;
    audio.fire("volumechange");
    expect(adapter.volume()).toBe(0.5);
  });

  it("setVolume clamps to [0, 1]", () => {
    const { adapter, audio } = makeAdapter();
    adapter.setVolume(-1);
    expect(audio.volume).toBe(0);
    adapter.setVolume(2);
    expect(audio.volume).toBe(1);
  });
});
