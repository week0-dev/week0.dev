import { describe, expect, it } from "vitest";
import {
  applyDrop,
  collectStackIds,
  findNodeById,
  findParentOf,
  findStackById,
  findStackContainingTab,
  insertTab,
  isDescendant,
  moveNode,
  moveTabToStack,
  normalizeLayout,
  removeTab,
  setActiveTab,
  splitStackWithTab,
  stack,
  split,
} from "../src/tree";

describe("stack/split constructors", () => {
  it("defaults active tab to the first", () => {
    const s = stack(["a", "b", "c"]);
    expect(s.active).toBe("a");
    expect(s.tabs).toEqual(["a", "b", "c"]);
  });

  it("refuses an empty stack", () => {
    expect(() => stack([])).toThrow();
  });

  it("normalises split sizes to sum to 100", () => {
    const s = split(
      "horizontal",
      [stack(["a"]), stack(["b"]), stack(["c"])],
      [1, 2, 1],
    );
    expect(s.sizes.reduce((x, y) => x + y, 0)).toBeCloseTo(100);
    expect(s.sizes[1]).toBeCloseTo(50);
  });

  it("falls back to even sizes when sizes length mismatches", () => {
    const s = split("horizontal", [stack(["a"]), stack(["b"])]);
    expect(s.sizes).toEqual([50, 50]);
  });
});

describe("findStackById", () => {
  it("returns a nested stack by id", () => {
    const root = split(
      "horizontal",
      [stack(["a"], "a", "left"), stack(["b"], "b", "right")],
      undefined,
      "root",
    );
    expect(findStackById(root, "right")?.tabs).toEqual(["b"]);
    expect(findStackById(root, "missing")).toBeNull();
  });
});

describe("findStackContainingTab", () => {
  it("locates a tab across splits", () => {
    const root = split("horizontal", [
      stack(["a", "b"], "a", "L"),
      stack(["c"], "c", "R"),
    ]);
    expect(findStackContainingTab(root, "b")?.id).toBe("L");
    expect(findStackContainingTab(root, "c")?.id).toBe("R");
    expect(findStackContainingTab(root, "zz")).toBeNull();
  });
});

describe("insertTab / removeTab / setActiveTab", () => {
  it("inserts at index and activates", () => {
    const next = insertTab(stack(["a", "b"], "a", "L"), "L", "c", 1);
    expect(next.kind).toBe("stack");
    if (next.kind !== "stack") return;
    expect(next.tabs).toEqual(["a", "c", "b"]);
    expect(next.active).toBe("c");
  });

  it("insert without activate keeps previous active", () => {
    const next = insertTab(stack(["a", "b"], "a", "L"), "L", "c", 1, {
      activate: false,
    });
    if (next.kind !== "stack") return;
    expect(next.active).toBe("a");
  });

  it("clamps insertion index", () => {
    const next = insertTab(stack(["a"], "a", "L"), "L", "c", 999);
    if (next.kind !== "stack") return;
    expect(next.tabs).toEqual(["a", "c"]);
  });

  it("removes a tab and re-points active when needed", () => {
    const next = removeTab(stack(["a", "b", "c"], "b", "L"), "L", "b");
    if (next.kind !== "stack") return;
    expect(next.tabs).toEqual(["a", "c"]);
    expect(next.active).toBe("a");
  });

  it("removeTab is identity for unknown tab", () => {
    const start = stack(["a"], "a", "L");
    expect(removeTab(start, "L", "zz")).toBe(start);
  });

  it("setActiveTab updates active or is identity", () => {
    const start = stack(["a", "b"], "a", "L");
    const next = setActiveTab(start, "L", "b");
    if (next.kind !== "stack") return;
    expect(next.active).toBe("b");
    expect(setActiveTab(start, "L", "a")).toBe(start);
    expect(setActiveTab(start, "L", "zz")).toBe(start);
  });
});

describe("splitStackWithTab", () => {
  const base = stack(["target"], "target", "T");

  it("creates horizontal split with new tab on the left", () => {
    const next = splitStackWithTab(base, "T", "new", "left");
    expect(next.kind).toBe("split");
    if (next.kind !== "split") return;
    expect(next.direction).toBe("horizontal");
    const [first, second] = next.children;
    expect(first.kind).toBe("stack");
    if (first.kind !== "stack") return;
    expect(first.tabs).toEqual(["new"]);
    expect(second).toBe(base);
  });

  it("right edge places the new stack after the target", () => {
    const next = splitStackWithTab(base, "T", "new", "right");
    if (next.kind !== "split") return;
    expect(next.children[0]).toBe(base);
    const trailing = next.children[1];
    if (trailing.kind !== "stack") return;
    expect(trailing.tabs).toEqual(["new"]);
  });

  it("top / bottom produce vertical splits", () => {
    const top = splitStackWithTab(base, "T", "new", "top");
    const bottom = splitStackWithTab(base, "T", "new", "bottom");
    if (top.kind !== "split" || bottom.kind !== "split") return;
    expect(top.direction).toBe("vertical");
    expect(bottom.direction).toBe("vertical");
  });
});

describe("normalizeLayout", () => {
  it("drops empty stacks and re-balances", () => {
    const root = split(
      "horizontal",
      [stack([""], "", "A"), stack(["x"], "x", "B")],
      [50, 50],
    );
    // Build an empty stack manually by removing its only tab.
    const withEmpty = removeTab(root, "A", "") as typeof root;
    const normalized = normalizeLayout(withEmpty);
    expect(normalized.kind).toBe("stack");
    if (normalized.kind !== "stack") return;
    expect(normalized.id).toBe("B");
  });

  it("flattens a split that ends up with one child", () => {
    const root = split("horizontal", [
      stack(["a"], "a", "A"),
      stack(["b"], "b", "B"),
    ]);
    const removed = removeTab(root, "A", "a");
    const normalized = normalizeLayout(removed);
    expect(normalized.kind).toBe("stack");
  });

  it("inlines nested same-direction splits", () => {
    const inner = split(
      "horizontal",
      [stack(["a"], "a", "A"), stack(["b"], "b", "B")],
      [30, 70],
    );
    const outer = split(
      "horizontal",
      [inner, stack(["c"], "c", "C")],
      [60, 40],
    );
    const normalized = normalizeLayout(outer);
    if (normalized.kind !== "split") throw new Error("expected split");
    expect(normalized.children.length).toBe(3);
    expect(collectStackIds(normalized)).toEqual(["A", "B", "C"]);
    expect(normalized.sizes.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
  });

  it("is idempotent", () => {
    const layout = split(
      "horizontal",
      [stack(["a"], "a"), stack(["b"], "b")],
      [60, 40],
    );
    const once = normalizeLayout(layout);
    const twice = normalizeLayout(once);
    expect(twice).toEqual(once);
  });
});

describe("applyDrop", () => {
  it("is a no-op for own-stack center drop", () => {
    const layout = stack(["a", "b"], "a", "L");
    const next = applyDrop(layout, "L", "a", {
      stackId: "L",
      zone: { kind: "center" },
    });
    expect(next).toBe(layout);
  });

  it("reorder within source stack adjusts for removal index", () => {
    const layout = stack(["a", "b", "c"], "a", "L");
    const next = applyDrop(layout, "L", "a", {
      stackId: "L",
      zone: { kind: "reorder", index: 2 },
    });
    if (next.kind !== "stack") throw new Error("expected stack");
    expect(next.tabs).toEqual(["b", "a", "c"]);
  });

  it("reorder across stacks moves the tab", () => {
    const layout = split(
      "horizontal",
      [stack(["a", "b"], "a", "L"), stack(["c", "d"], "c", "R")],
      [50, 50],
    );
    const next = applyDrop(layout, "L", "a", {
      stackId: "R",
      zone: { kind: "reorder", index: 1 },
    });
    if (next.kind !== "split") throw new Error("expected split");
    const L = findStackById(next, "L");
    const R = findStackById(next, "R");
    expect(L?.tabs).toEqual(["b"]);
    expect(R?.tabs).toEqual(["c", "a", "d"]);
  });

  it("edge drop replaces target with a split", () => {
    const layout = split(
      "horizontal",
      [stack(["a", "b"], "a", "L"), stack(["c"], "c", "R")],
      [50, 50],
    );
    const next = applyDrop(layout, "L", "a", {
      stackId: "R",
      zone: { kind: "edge", edge: "right" },
    });
    // L now has only "b"; R was wrapped in a horizontal split with "a" on the right.
    const L = findStackContainingTab(next, "b");
    expect(L?.tabs).toEqual(["b"]);
    const movedTo = findStackContainingTab(next, "a");
    expect(movedTo?.tabs).toEqual(["a"]);
  });

  it("edge drop that empties the source collapses it", () => {
    const layout = split(
      "horizontal",
      [stack(["a"], "a", "L"), stack(["c"], "c", "R")],
      [50, 50],
    );
    const next = applyDrop(layout, "L", "a", {
      stackId: "R",
      zone: { kind: "edge", edge: "right" },
    });
    // L had only "a"; removing it collapses L, then the split gets inlined.
    expect(findStackById(next, "L")).toBeNull();
    expect(findStackContainingTab(next, "a")?.tabs).toEqual(["a"]);
    expect(findStackContainingTab(next, "c")?.tabs).toEqual(["c"]);
  });

  it("center drop appends to target's tab list", () => {
    const layout = split(
      "horizontal",
      [stack(["a", "b"], "a", "L"), stack(["c"], "c", "R")],
      [50, 50],
    );
    const next = applyDrop(layout, "L", "a", {
      stackId: "R",
      zone: { kind: "center" },
    });
    const R = findStackById(next, "R");
    expect(R?.tabs).toEqual(["c", "a"]);
  });
});

describe("findNodeById / findParentOf", () => {
  const layout = split(
    "horizontal",
    [
      stack(["a"], "a", "L"),
      split(
        "vertical",
        [stack(["b"], "b", "TR"), stack(["c"], "c", "BR")],
        [50, 50],
        "right-split",
      ),
    ],
    [50, 50],
    "root",
  );

  it("findNodeById matches splits and stacks", () => {
    expect(findNodeById(layout, "root")?.id).toBe("root");
    expect(findNodeById(layout, "right-split")?.id).toBe("right-split");
    expect(findNodeById(layout, "BR")?.id).toBe("BR");
    expect(findNodeById(layout, "missing")).toBeNull();
  });

  it("findParentOf returns parent split and index", () => {
    const parentL = findParentOf(layout, "L");
    expect(parentL?.parent.id).toBe("root");
    expect(parentL?.index).toBe(0);

    const parentBR = findParentOf(layout, "BR");
    expect(parentBR?.parent.id).toBe("right-split");
    expect(parentBR?.index).toBe(1);
  });

  it("findParentOf returns null for the root", () => {
    expect(findParentOf(layout, "root")).toBeNull();
  });

  it("findParentOf returns null for not-found", () => {
    expect(findParentOf(layout, "missing")).toBeNull();
  });
});

describe("isDescendant", () => {
  const layout = split(
    "horizontal",
    [
      stack(["a"], "a", "L"),
      split(
        "vertical",
        [stack(["b"], "b", "TR"), stack(["c"], "c", "BR")],
        [50, 50],
        "right-split",
      ),
    ],
    [50, 50],
    "root",
  );

  it("is true for self", () => {
    expect(isDescendant(layout, "root", "root")).toBe(true);
    expect(isDescendant(layout, "right-split", "right-split")).toBe(true);
  });

  it("is true for a descendant", () => {
    expect(isDescendant(layout, "root", "BR")).toBe(true);
    expect(isDescendant(layout, "right-split", "BR")).toBe(true);
  });

  it("is false for a non-descendant", () => {
    expect(isDescendant(layout, "L", "BR")).toBe(false);
    expect(isDescendant(layout, "right-split", "L")).toBe(false);
  });

  it("is false when ancestor id is missing", () => {
    expect(isDescendant(layout, "missing", "L")).toBe(false);
  });
});

describe("moveNode", () => {
  it("is a no-op when source equals target parent", () => {
    const layout = split(
      "horizontal",
      [stack(["a"], "a", "L"), stack(["b"], "b", "R")],
      [50, 50],
      "root",
    );
    expect(moveNode(layout, "root", "root", 0)).toBe(layout);
  });

  it("is a no-op when root is being moved", () => {
    const layout = split(
      "horizontal",
      [stack(["a"], "a", "L"), stack(["b"], "b", "R")],
      [50, 50],
      "root",
    );
    expect(moveNode(layout, "root", "any", 0)).toBe(layout);
  });

  it("rejects moves into own descendant (cycle)", () => {
    const layout = split(
      "horizontal",
      [
        stack(["a"], "a", "L"),
        split(
          "vertical",
          [stack(["b"], "b", "TR"), stack(["c"], "c", "BR")],
          [50, 50],
          "right-split",
        ),
      ],
      [50, 50],
      "root",
    );
    expect(moveNode(layout, "right-split", "BR", 0)).toBe(layout);
    expect(moveNode(layout, "right-split", "right-split", 0)).toBe(layout);
  });

  it("reorders siblings within the same parent split", () => {
    const layout = split(
      "horizontal",
      [stack(["a"], "a", "L"), stack(["b"], "b", "M"), stack(["c"], "c", "R")],
      [33, 34, 33],
      "root",
    );
    // Move L to after R → children should be [M, R, L]
    const next = moveNode(layout, "L", "root", 3);
    if (next.kind !== "split") throw new Error("expected split");
    expect(next.children.map((c) => c.id)).toEqual(["M", "R", "L"]);
  });

  it("same-parent move at identity index is a no-op", () => {
    const layout = split(
      "horizontal",
      [stack(["a"], "a", "L"), stack(["b"], "b", "R")],
      [50, 50],
      "root",
    );
    // Inserting L at index 0 (its current slot) or index 1 (after removal
    // lands at 0) is identity in both cases.
    expect(moveNode(layout, "L", "root", 0)).toBe(layout);
    expect(moveNode(layout, "L", "root", 1)).toBe(layout);
  });

  it("reparents a stack into a different split", () => {
    const layout = split(
      "horizontal",
      [
        stack(["a"], "a", "L"),
        split(
          "vertical",
          [stack(["b"], "b", "TR"), stack(["c"], "c", "BR")],
          [50, 50],
          "right-split",
        ),
      ],
      [50, 50],
      "root",
    );
    // Move L into right-split as last child.
    const next = moveNode(layout, "L", "right-split", 2);
    // root's children collapse to just the right-split; normalize flattens
    // the single-child parent.
    if (next.kind !== "split") throw new Error("expected split");
    expect(next.direction).toBe("vertical");
    expect(next.children.map((c) => c.id)).toEqual(["TR", "BR", "L"]);
  });
});

describe("moveTabToStack", () => {
  it("moves a tab across stacks", () => {
    const layout = split(
      "horizontal",
      [stack(["a", "b"], "a", "L"), stack(["c"], "c", "R")],
      [50, 50],
      "root",
    );
    const next = moveTabToStack(layout, "a", "R", 0);
    expect(findStackById(next, "L")?.tabs).toEqual(["b"]);
    expect(findStackById(next, "R")?.tabs).toEqual(["a", "c"]);
  });

  it("reorders within the same stack", () => {
    const layout = stack(["a", "b", "c"], "a", "L");
    const next = moveTabToStack(layout, "a", "L", 2);
    if (next.kind !== "stack") throw new Error("expected stack");
    expect(next.tabs).toEqual(["b", "a", "c"]);
  });

  it("is a no-op for a missing tab", () => {
    const layout = stack(["a"], "a", "L");
    expect(moveTabToStack(layout, "missing", "L", 0)).toBe(layout);
  });

  it("is a no-op when tab stays at its slot", () => {
    const layout = stack(["a", "b"], "a", "L");
    // Moving "a" to its own slot (0) or the equivalent next slot (1) both
    // identity.
    expect(moveTabToStack(layout, "a", "L", 0)).toBe(layout);
    expect(moveTabToStack(layout, "a", "L", 1)).toBe(layout);
  });

  it("collapses a stack that becomes empty after a cross-stack move", () => {
    const layout = split(
      "horizontal",
      [stack(["a"], "a", "L"), stack(["b"], "b", "R")],
      [50, 50],
      "root",
    );
    const next = moveTabToStack(layout, "a", "R", 0);
    // L had only "a"; after the move it's empty and gets collapsed, leaving
    // R as the only remaining stack.
    expect(findStackById(next, "L")).toBeNull();
    expect(findStackContainingTab(next, "a")?.id).toBe("R");
  });
});
