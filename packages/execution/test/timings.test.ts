import { describe, it, expect } from "vitest";
import { withTiming, withTimingSync } from "../src/core/timings";
import type { Timing } from "../src/core/types";

describe("withTiming", () => {
  it("emits a timing with a non-negative duration", async () => {
    const timings: Timing[] = [];
    const result = await withTiming(
      { onTiming: (t) => timings.push(t) },
      "jdk-fetch",
      async () => {
        await new Promise((r) => setTimeout(r, 5));
        return 42;
      },
    );
    expect(result).toBe(42);
    expect(timings).toHaveLength(1);
    expect(timings[0].phase).toBe("jdk-fetch");
    expect(timings[0].ms).toBeGreaterThanOrEqual(0);
  });

  it("still emits a timing when the wrapped fn throws", async () => {
    const timings: Timing[] = [];
    await expect(
      withTiming({ onTiming: (t) => timings.push(t) }, "vm-run", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(timings).toHaveLength(1);
    expect(timings[0].phase).toBe("vm-run");
  });

  it("is a no-op when hooks is undefined", async () => {
    const result = await withTiming(undefined, "teavm-compile", async () => 7);
    expect(result).toBe(7);
  });
});

describe("withTimingSync", () => {
  it("emits a timing for sync work", () => {
    const timings: Timing[] = [];
    const result = withTimingSync(
      { onTiming: (t) => timings.push(t) },
      "teavm-compile",
      () => "ok",
    );
    expect(result).toBe("ok");
    expect(timings).toHaveLength(1);
    expect(timings[0].phase).toBe("teavm-compile");
    expect(timings[0].ms).toBeGreaterThanOrEqual(0);
  });

  it("emits a timing when the wrapped fn throws", () => {
    const timings: Timing[] = [];
    expect(() =>
      withTimingSync({ onTiming: (t) => timings.push(t) }, "vm-run", () => {
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(timings).toHaveLength(1);
    expect(timings[0].phase).toBe("vm-run");
  });
});
