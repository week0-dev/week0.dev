import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot } from "solid-js";
import { PlainFileSink, type ReplayEvent } from "@week0/events";
import { createReplayController } from "../src/controller";

// Node doesn't ship RAF. Shim with setTimeout so Solid effects + ReplayClock
// run; tests then use `vi.runAllTimersAsync()` or just drive state via
// user intent calls that don't depend on the RAF loop running.
function ensureRafShim() {
  const g = globalThis as unknown as {
    requestAnimationFrame?: (cb: FrameRequestCallback) => number;
    cancelAnimationFrame?: (id: number) => void;
  };
  if (typeof g.requestAnimationFrame === "undefined") {
    g.requestAnimationFrame = (cb) =>
      setTimeout(() => cb(performance.now()), 16) as unknown as number;
    g.cancelAnimationFrame = (id) => clearTimeout(id);
  }
}

class FakeAudio extends EventTarget {
  currentTime = 0;
  readyState = 2;
  duration = 60;
  paused = true;
  volume = 1;
  error: { message: string } | null = null;

  play = vi.fn(async () => {
    this.paused = false;
  });
  pause = vi.fn(() => {
    this.paused = true;
  });

  get playCalls() {
    return this.play.mock.calls.length;
  }

  fire(type: string) {
    this.dispatchEvent(new Event(type));
  }
}

function makeStream(): ReplayEvent[] {
  const edit = (t: number, text: string): ReplayEvent => ({
    t,
    type: "edit",
    file: "Main.java",
    changes: [
      {
        range: {
          startLineNumber: 1,
          startColumn: 1,
          endLineNumber: 1,
          endColumn: 1,
        },
        text,
      },
    ],
  });
  return [
    { t: 0, type: "init", files: { "Main.java": "" }, activeFile: "Main.java" },
    edit(100, "a"),
    edit(200, "b"),
    edit(300, "c"),
    { t: 400, type: "auto-pause", resumeOn: "button" },
    edit(500, "d"),
  ];
}

function setup() {
  ensureRafShim();
  const audio = new FakeAudio();
  const sink = new PlainFileSink();
  let dispose = () => {};
  let controller!: ReturnType<typeof createReplayController>;
  createRoot((d) => {
    dispose = d;
    controller = createReplayController({
      events: makeStream(),
      audio: audio as unknown as HTMLAudioElement,
      initialSink: sink,
      // Tests need deterministic transitions; skip the UI debounce.
      loadingDebounceMs: 0,
    });
  });
  return { audio, sink, controller, dispose };
}

async function flush() {
  // Solid schedules effects via microtasks; chained effects need multiple
  // drains. The trailing setTimeout drains the RAF shim too.
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
  await new Promise((r) => setTimeout(r, 0));
}

describe("createReplayController - PlaybackState FSM", () => {
  it("starts in paused state", () => {
    const { controller, dispose } = setup();
    expect(controller.state().kind).toBe("paused");
    dispose();
  });

  it("paused + play (adapter ready) → playing", async () => {
    const { controller, audio, dispose } = setup();
    await controller.play();
    await flush();
    expect(controller.state().kind).toBe("playing");
    expect(audio.playCalls).toBeGreaterThan(0);
    dispose();
  });

  it("playing + pause → paused", async () => {
    const { controller, dispose } = setup();
    await controller.play();
    await flush();
    controller.pause();
    await flush();
    expect(controller.state().kind).toBe("paused");
    dispose();
  });

  it("seek drives clock + engine + adapter atomically", () => {
    const { controller, audio, sink, dispose } = setup();
    controller.seek(250);
    // Clock advanced
    expect(controller.currentMs()).toBe(250);
    // Engine applied events up to 250: "a", "b"
    expect(sink.snapshotFiles()["Main.java"]).toBe("ba");
    // Adapter wrote currentTime
    expect(audio.currentTime).toBe(0.25);
    dispose();
  });

  it("play + adapter seeking → loading(seeking), seeked → playing", async () => {
    const { controller, audio, dispose } = setup();
    // Simulate an in-flight seek before play (adapter status === seeking).
    controller.seek(300);
    await flush();
    await controller.play();
    await flush();
    expect(controller.state().kind).toBe("loading");

    // Resolve adapter seek.
    audio.currentTime = 0.3;
    audio.fire("seeked");
    await flush();
    expect(controller.state().kind).toBe("playing");
    dispose();
  });

  it("playing + adapter waiting → loading(buffering)", async () => {
    const { controller, audio, dispose } = setup();
    await controller.play();
    await flush();
    audio.fire("waiting");
    await flush();
    const s = controller.state();
    expect(s.kind).toBe("loading");
    if (s.kind === "loading") expect(s.reason).toBe("buffering");
    dispose();
  });

  it("clock is paused while FSM is loading", async () => {
    const { controller, audio, dispose } = setup();
    await controller.play();
    await flush();
    audio.fire("waiting");
    await flush();
    const posBefore = controller.currentMs();
    // In loading state, clock shouldn't be advancing.
    await new Promise((r) => setTimeout(r, 50));
    expect(controller.currentMs()).toBe(posBefore);
    expect(controller.state().kind).toBe("loading");
    dispose();
  });

  it("engine auto-pause event → auto-paused state", async () => {
    const { controller, dispose } = setup();
    await controller.play();
    await flush();
    // Seeking past t=400 crosses the auto-pause event; engine triggers
    // via its own apply loop.
    controller.seek(450);
    await flush();
    const s = controller.state();
    expect(s.kind).toBe("auto-paused");
    if (s.kind === "auto-paused") expect(s.resumeOn).toBe("button");
    dispose();
  });

  it("auto-paused + play() → playing (single-call resume+play)", async () => {
    const { controller, audio, dispose } = setup();
    await controller.play();
    await flush();
    controller.seek(450);
    await flush();
    expect(controller.state().kind).toBe("auto-paused");
    await controller.play();
    await flush();
    // The scrub to 450 left the adapter in `seeking`; FSM surfaces that
    // as `loading` until the browser confirms the seek.
    expect(controller.state().kind).toBe("loading");
    audio.currentTime = 0.45;
    audio.fire("seeked");
    await flush();
    expect(controller.state().kind).toBe("playing");
    dispose();
  });

  it("auto-paused + seek → paused (clears auto-pause)", async () => {
    const { controller, dispose } = setup();
    await controller.play();
    await flush();
    controller.seek(450);
    await flush();
    expect(controller.state().kind).toBe("auto-paused");
    controller.seek(100);
    await flush();
    expect(controller.state().kind).toBe("paused");
    dispose();
  });

  it("adapter error → error state, pauses clock", async () => {
    const { controller, audio, dispose } = setup();
    await controller.play();
    await flush();
    audio.error = { message: "decode failed" };
    audio.fire("error");
    await flush();
    const s = controller.state();
    expect(s.kind).toBe("error");
    if (s.kind === "error") expect(s.message).toBe("decode failed");
    dispose();
  });

  it("durationMs tracks adapter duration (from audio element), not event-last", () => {
    const { controller, dispose } = setup();
    // FakeAudio defaults to duration=60s, so controller should report
    // 60000ms - not 500ms (the last event's t).
    expect(controller.durationMs()).toBe(60_000);
    dispose();
  });

  it("audio `ended` event → ended state, pauses clock + audio", async () => {
    const { controller, audio, dispose } = setup();
    await controller.play();
    await flush();
    expect(controller.state().kind).toBe("playing");
    audio.fire("ended");
    await flush();
    expect(controller.state().kind).toBe("ended");
    // Audio should have been paused by the controller's ended handler.
    expect(audio.pause).toHaveBeenCalled();
    dispose();
  });

  it("scrub coalescing: multiple seeks in flight resolve to final target", async () => {
    const { controller, audio, dispose } = setup();
    await controller.play();
    await flush();

    controller.seek(100);
    await flush();
    controller.seek(200);
    controller.seek(300);
    await flush();

    // Adapter holds the first write and coalesces newer targets.
    expect(audio.currentTime).toBe(0.1);
    // State stays in loading(seeking) until seeked drains.
    expect(controller.state().kind).toBe("loading");

    audio.currentTime = 0.1;
    audio.fire("seeked");
    await flush();
    // Adapter dispatches the newest pending target.
    expect(audio.currentTime).toBe(0.3);

    audio.currentTime = 0.3;
    audio.fire("seeked");
    await flush();
    expect(controller.state().kind).toBe("playing");
    dispose();
  });
});
