import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  chooseRecorderCodec,
  recorderCodecCandidates,
  storageContentTypeFor,
} from "../src/codec";

type IsTypeSupported = (mime: string) => boolean;

function stubMediaRecorder(isTypeSupported: IsTypeSupported) {
  const g = globalThis as unknown as {
    MediaRecorder?: { isTypeSupported: IsTypeSupported };
  };
  g.MediaRecorder = { isTypeSupported };
}

function clearMediaRecorder() {
  const g = globalThis as unknown as { MediaRecorder?: unknown };
  delete g.MediaRecorder;
}

describe("chooseRecorderCodec", () => {
  afterEach(() => {
    clearMediaRecorder();
    vi.restoreAllMocks();
  });

  it("returns null when MediaRecorder is unavailable", () => {
    clearMediaRecorder();
    expect(chooseRecorderCodec()).toBeNull();
  });

  it("returns the first supported candidate in preference order", () => {
    stubMediaRecorder((mime) => mime === "audio/webm;codecs=opus");
    const codec = chooseRecorderCodec();
    expect(codec?.recorderMime).toBe("audio/webm;codecs=opus");
    expect(codec?.extension).toBe("webm");
    expect(codec?.needsWebmDurationFix).toBe(true);
  });

  it("falls back to ogg when webm is not supported", () => {
    stubMediaRecorder((mime) => mime.startsWith("audio/ogg"));
    const codec = chooseRecorderCodec();
    expect(codec?.recorderMime).toBe("audio/ogg;codecs=opus");
    expect(codec?.extension).toBe("ogg");
    expect(codec?.needsWebmDurationFix).toBe(false);
  });

  it("falls back to mp4 as last resort", () => {
    stubMediaRecorder((mime) => mime.startsWith("audio/mp4"));
    const codec = chooseRecorderCodec();
    expect(codec?.recorderMime).toBe("audio/mp4;codecs=mp4a.40.2");
    expect(codec?.extension).toBe("mp4");
  });

  it("returns null when no candidate is supported", () => {
    stubMediaRecorder(() => false);
    expect(chooseRecorderCodec()).toBeNull();
  });

  it("preference order places webm before ogg before mp4", () => {
    const mimes = recorderCodecCandidates.map((c) => c.recorderMime);
    const webmIdx = mimes.findIndex((m) => m.startsWith("audio/webm"));
    const oggIdx = mimes.findIndex((m) => m.startsWith("audio/ogg"));
    const mp4Idx = mimes.findIndex((m) => m.startsWith("audio/mp4"));
    expect(webmIdx).toBeLessThan(oggIdx);
    expect(oggIdx).toBeLessThan(mp4Idx);
  });
});

describe("storageContentTypeFor", () => {
  it("maps each extension to its canonical content-type", () => {
    expect(storageContentTypeFor("webm")).toBe("audio/webm");
    expect(storageContentTypeFor("ogg")).toBe("audio/ogg");
    expect(storageContentTypeFor("mp4")).toBe("audio/mp4");
  });
});
