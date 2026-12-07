import { describe, expect, it } from "vitest";
import { computeZone, EDGE_THRESHOLD, zoneToOverlayRect } from "../src/zone";

const rect = { left: 0, top: 0, width: 400, height: 400 };
const tabBarBottom = 40;

describe("computeZone - tab-bar region", () => {
  it("returns reorder index when cursor is above tab-bar bottom", () => {
    // Midpoints [50, 150, 250]; cursor at 100 is between tabs 0 and 1,
    // so insertion index 1 (drop before tab 1).
    const zone = computeZone({
      cursor: { x: 100, y: 20 },
      stackRect: rect,
      tabBarBottom,
      tabMidpointsX: [50, 150, 250],
    });
    expect(zone).toEqual({ kind: "reorder", index: 1 });
  });

  it("insertion index past the last midpoint goes to end", () => {
    const zone = computeZone({
      cursor: { x: 999, y: 10 },
      stackRect: rect,
      tabBarBottom,
      tabMidpointsX: [50, 150, 250],
    });
    expect(zone).toEqual({ kind: "reorder", index: 3 });
  });

  it("empty tab bar resolves to index 0", () => {
    const zone = computeZone({
      cursor: { x: 50, y: 10 },
      stackRect: rect,
      tabBarBottom,
      tabMidpointsX: [],
    });
    expect(zone).toEqual({ kind: "reorder", index: 0 });
  });
});

describe("computeZone - body region", () => {
  const base = { stackRect: rect, tabBarBottom, tabMidpointsX: [] };

  it("centre of body is center zone", () => {
    const zone = computeZone({ ...base, cursor: { x: 200, y: 220 } });
    expect(zone).toEqual({ kind: "center" });
  });

  it("left edge within threshold is left", () => {
    const zone = computeZone({ ...base, cursor: { x: 10, y: 220 } });
    expect(zone).toEqual({ kind: "edge", edge: "left" });
  });

  it("right edge within threshold is right", () => {
    const zone = computeZone({ ...base, cursor: { x: 390, y: 220 } });
    expect(zone).toEqual({ kind: "edge", edge: "right" });
  });

  it("top edge resolves to top", () => {
    const zone = computeZone({ ...base, cursor: { x: 200, y: 60 } });
    expect(zone).toEqual({ kind: "edge", edge: "top" });
  });

  it("bottom edge resolves to bottom", () => {
    const zone = computeZone({ ...base, cursor: { x: 200, y: 390 } });
    expect(zone).toEqual({ kind: "edge", edge: "bottom" });
  });

  it("corner resolves by dominant axis (closer edge wins)", () => {
    // In top-left corner but closer to the left edge than the top edge →
    // picks left.
    const zone = computeZone({ ...base, cursor: { x: 5, y: 70 } });
    expect(zone).toEqual({ kind: "edge", edge: "left" });
  });

  it("threshold boundary rejects exact T", () => {
    // cursor at exactly T fraction from edge → dx === T, not < T → center.
    const x = rect.left + rect.width * EDGE_THRESHOLD;
    const bodyMid = tabBarBottom + (rect.top + rect.height - tabBarBottom) / 2;
    const zone = computeZone({
      ...base,
      cursor: { x, y: bodyMid },
    });
    expect(zone).toEqual({ kind: "center" });
  });
});

describe("zoneToOverlayRect", () => {
  it("returns null for reorder (reorder uses a different indicator)", () => {
    expect(zoneToOverlayRect({ kind: "reorder", index: 0 })).toBeNull();
  });
  it("center fills the body", () => {
    expect(zoneToOverlayRect({ kind: "center" })).toEqual({
      top: 0,
      left: 0,
      width: 100,
      height: 100,
    });
  });
  it("edge rects partition correctly", () => {
    expect(zoneToOverlayRect({ kind: "edge", edge: "left" })).toEqual({
      top: 0,
      left: 0,
      width: 50,
      height: 100,
    });
    expect(zoneToOverlayRect({ kind: "edge", edge: "right" })).toEqual({
      top: 0,
      left: 50,
      width: 50,
      height: 100,
    });
    expect(zoneToOverlayRect({ kind: "edge", edge: "top" })).toEqual({
      top: 0,
      left: 0,
      width: 100,
      height: 50,
    });
    expect(zoneToOverlayRect({ kind: "edge", edge: "bottom" })).toEqual({
      top: 50,
      left: 0,
      width: 100,
      height: 50,
    });
  });
});
