import { describe, expect, it } from "vitest";
import { makeLineNumbersFn } from "../src/CodeEditor/hiddenRegions";

const range = (startLineNumber: number, endLineNumber: number) => ({
  startLineNumber,
  startColumn: 1,
  endLineNumber,
  endColumn: 1,
});

describe("makeLineNumbersFn", () => {
  it("no ranges → identity", () => {
    const fn = makeLineNumbersFn([]);
    expect(fn(1)).toBe("1");
    expect(fn(42)).toBe("42");
  });

  it("single leading hidden block shifts subsequent lines down", () => {
    const fn = makeLineNumbersFn([range(1, 4)]);
    expect(fn(5)).toBe("1");
    expect(fn(6)).toBe("2");
    expect(fn(7)).toBe("3");
  });

  it("hidden block in the middle shifts only lines after it", () => {
    const fn = makeLineNumbersFn([range(3, 5)]);
    expect(fn(1)).toBe("1");
    expect(fn(2)).toBe("2");
    expect(fn(6)).toBe("3");
    expect(fn(7)).toBe("4");
  });

  it("multiple hidden blocks accumulate", () => {
    const fn = makeLineNumbersFn([range(2, 3), range(7, 8)]);
    expect(fn(1)).toBe("1");
    expect(fn(4)).toBe("2");
    expect(fn(5)).toBe("3");
    expect(fn(6)).toBe("4");
    expect(fn(9)).toBe("5");
    expect(fn(10)).toBe("6");
  });

  it("lines inside a hidden range return empty string", () => {
    const fn = makeLineNumbersFn([range(2, 4)]);
    expect(fn(2)).toBe("");
    expect(fn(3)).toBe("");
    expect(fn(4)).toBe("");
  });

  it("single-line hidden range counts as one hidden line", () => {
    const fn = makeLineNumbersFn([range(3, 3)]);
    expect(fn(2)).toBe("2");
    expect(fn(3)).toBe("");
    expect(fn(4)).toBe("3");
  });
});
