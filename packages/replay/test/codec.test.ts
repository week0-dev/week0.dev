import { describe, expect, it } from "vitest";
import { recordingMimeConfiguration } from "../src/codec";

describe("recordingMimeConfiguration", () => {
  it("stores recordings as .m4a served as audio/mp4", () => {
    expect(recordingMimeConfiguration()).toEqual({
      storageMime: "audio/mp4",
      extension: "m4a",
    });
  });
});
