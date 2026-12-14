import { describe, expect, it } from "vitest";
import {
  clampSelectionToVisible,
  makeLineNumbersFn,
  rangeOverlapsHidden,
} from "../src/CodeEditor/hiddenRegions";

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

describe("rangeOverlapsHidden", () => {
  const edit = (sL: number, sC: number, eL: number, eC: number) => ({
    startLineNumber: sL,
    startColumn: sC,
    endLineNumber: eL,
    endColumn: eC,
  });

  it("returns false when edit is strictly before any hidden range", () => {
    expect(rangeOverlapsHidden(edit(1, 1, 2, 5), [range(5, 7)])).toBe(false);
  });

  it("returns false when edit is strictly after all hidden ranges", () => {
    expect(rangeOverlapsHidden(edit(10, 1, 11, 1), [range(5, 7)])).toBe(false);
  });

  it("returns true when edit sits entirely inside a hidden range", () => {
    expect(rangeOverlapsHidden(edit(6, 1, 6, 5), [range(5, 7)])).toBe(true);
  });

  it("returns true when edit range touches a hidden range at line boundary", () => {
    // Backspace / delete-line at (5, maxCol → 6, 1) crossing into hidden [6,9].
    expect(rangeOverlapsHidden(edit(5, 20, 6, 1), [range(6, 9)])).toBe(true);
  });

  it("returns true when edit spans across a hidden range", () => {
    expect(rangeOverlapsHidden(edit(3, 1, 10, 1), [range(5, 7)])).toBe(true);
  });

  it("no hidden ranges → never overlaps", () => {
    expect(rangeOverlapsHidden(edit(1, 1, 10, 1), [])).toBe(false);
  });
});

describe("clampSelectionToVisible", () => {
  const sel = (aL: number, aC: number, pL: number, pC: number) => ({
    selectionStartLineNumber: aL,
    selectionStartColumn: aC,
    positionLineNumber: pL,
    positionColumn: pC,
  });
  const maxColStub = (_line: number) => 99;

  it("no hidden ranges → no clamp", () => {
    expect(clampSelectionToVisible(sel(1, 1, 5, 1), [], maxColStub)).toBeNull();
  });

  it("selection entirely inside visible region → no clamp", () => {
    expect(
      clampSelectionToVisible(sel(2, 1, 4, 1), [range(6, 9)], maxColStub),
    ).toBeNull();
  });

  it("cursor extends down into hideBelow → clamp cursor to line before range", () => {
    // Anchor on last visible line 5, cursor shift-dragged into hidden [6,9].
    const clamped = clampSelectionToVisible(
      sel(5, 1, 7, 1),
      [range(6, 9)],
      maxColStub,
    );
    expect(clamped).toEqual({
      selectionStartLineNumber: 5,
      selectionStartColumn: 1,
      positionLineNumber: 5,
      positionColumn: 99,
    });
  });

  it("cursor extends up into hideAbove → clamp cursor to line after range", () => {
    // Anchor at visible line 5, cursor shift-up past hideAbove [1,4].
    const clamped = clampSelectionToVisible(
      sel(5, 1, 2, 1),
      [range(1, 4)],
      maxColStub,
    );
    expect(clamped).toEqual({
      selectionStartLineNumber: 5,
      selectionStartColumn: 1,
      positionLineNumber: 5,
      positionColumn: 1,
    });
  });

  it("cursor spans past a mid-file hidden range → clamp to the near side", () => {
    const clamped = clampSelectionToVisible(
      sel(2, 1, 10, 5),
      [range(5, 7)],
      maxColStub,
    );
    expect(clamped).toEqual({
      selectionStartLineNumber: 2,
      selectionStartColumn: 1,
      positionLineNumber: 4,
      positionColumn: 99,
    });
  });

  it("Ctrl+A across hideAbove + hideBelow clamps both endpoints", () => {
    // Model has hidden [1,4] and [7,9]; Ctrl+A → (1,1) → (9,99).
    const clamped = clampSelectionToVisible(
      sel(1, 1, 9, 99),
      [range(1, 4), range(7, 9)],
      maxColStub,
    );
    expect(clamped).toEqual({
      selectionStartLineNumber: 5,
      selectionStartColumn: 1,
      positionLineNumber: 6,
      positionColumn: 99,
    });
  });

  it("anchor above and cursor past a mid-file range clamps cursor only", () => {
    const clamped = clampSelectionToVisible(
      sel(10, 1, 2, 1),
      [range(5, 7)],
      maxColStub,
    );
    expect(clamped).toEqual({
      selectionStartLineNumber: 10,
      selectionStartColumn: 1,
      positionLineNumber: 8,
      positionColumn: 1,
    });
  });
});
