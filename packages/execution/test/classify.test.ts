// Exhaustive-ish assertions for classifyRunFailure. We can't easily
// trigger every real-world failure shape in a unit test (needs a live
// VM), but we CAN pin the classifier's behaviour across the shapes
// we've observed or expect under JSPI.

import { describe, it, expect } from "vitest";
import { classifyRunFailure, OOM_PATTERNS } from "../src/core/classify";

describe("classifyRunFailure", () => {
  it("returns likely-oom for OutOfMemoryError messages (Java-thrown)", () => {
    const err = new Error("java.lang.OutOfMemoryError: Java heap space");
    expect(classifyRunFailure(err, undefined)).toBe("likely-oom");
  });

  it("returns likely-oom for wasm memory-access traps", () => {
    const err = new Error(
      "WebAssembly.RuntimeError: memory access out of bounds",
    );
    expect(classifyRunFailure(err, undefined)).toBe("likely-oom");
  });

  it("returns likely-oom for memory.grow allocation failures", () => {
    const err = new Error("allocation failed: cannot enlarge memory");
    expect(classifyRunFailure(err, undefined)).toBe("likely-oom");
  });

  it("prefers the trap message when both err + trap reference memory", () => {
    const err = new Error("something went wrong");
    const trap = {
      name: "RuntimeError",
      message: "out of bounds memory access at offset 0x100000000",
    };
    expect(classifyRunFailure(err, trap)).toBe("likely-oom");
  });

  it("returns wasm-trap for a trap that isn't an OOM pattern", () => {
    const err = new Error("instance trapped");
    const trap = {
      name: "RuntimeError",
      message: "unreachable executed",
    };
    expect(classifyRunFailure(err, trap)).toBe("wasm-trap");
  });

  it("returns wasm-trap for a real WebAssembly.RuntimeError without an OOM shape", () => {
    // Can't construct a real one cleanly in all envs; the classifier
    // checks via instanceof — mimic that.
    const Runtime = WebAssembly.RuntimeError;
    const err = new Runtime("div by zero");
    expect(classifyRunFailure(err, undefined)).toBe("wasm-trap");
  });

  it("returns runtime-error for a plain Error without OOM or trap context", () => {
    const err = new Error("something unexpected");
    expect(classifyRunFailure(err, undefined)).toBe("runtime-error");
  });

  it("returns unknown for non-Error throws (string, object, undefined)", () => {
    expect(classifyRunFailure("literally a string", undefined)).toBe("unknown");
    expect(classifyRunFailure({ code: 42 }, undefined)).toBe("unknown");
    expect(classifyRunFailure(undefined, undefined)).toBe("unknown");
  });

  it("OOM_PATTERNS covers every message we care about", () => {
    const expectedMatches = [
      "out of bounds memory access",
      "memory access out of bounds",
      "memory.grow",
      "allocation failed",
      "allocator ran out of memory",
      "cannot enlarge memory",
      "OutOfMemoryError",
      "Java heap space",
      "maximum memory size exceeded",
    ];
    for (const msg of expectedMatches) {
      expect(
        OOM_PATTERNS.some((p) => p.test(msg)),
        `no OOM pattern matched "${msg}"`,
      ).toBe(true);
    }
  });
});
