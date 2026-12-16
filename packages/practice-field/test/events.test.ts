import { describe, expect, it } from "vitest";
import {
  applyEvent,
  emptySnapshot,
  robotTypeFromOrdinal,
  type PracticeFieldEvent,
} from "../src";

describe("applyEvent", () => {
  it("spawns a robot with default heading and bumps tick", () => {
    const after = applyEvent(emptySnapshot(), {
      kind: "robot-spawned",
      id: 0,
      type: "pusher",
      x: 2,
      y: 3,
    });
    expect(after.state.tick).toBe(1);
    expect(after.state.robots).toEqual([
      { id: 0, type: "pusher", x: 2, y: 3, heading: 0 },
    ]);
  });

  it("applies robot-moved to the matching id only", () => {
    const seeded: readonly PracticeFieldEvent[] = [
      { kind: "robot-spawned", id: 0, type: "pusher", x: 1, y: 1 },
      { kind: "robot-spawned", id: 1, type: "arm", x: 3, y: 3 },
      { kind: "robot-moved", id: 0, x: 2, y: 1, heading: 0 },
    ];
    const after = seeded.reduce(applyEvent, emptySnapshot());
    expect(after.state.tick).toBe(3);
    expect(after.state.robots).toEqual([
      { id: 0, type: "pusher", x: 2, y: 1, heading: 0 },
      { id: 1, type: "arm", x: 3, y: 3, heading: 0 },
    ]);
  });

  it("silently drops robot-moved for unknown ids", () => {
    const after = applyEvent(emptySnapshot(), {
      kind: "robot-moved",
      id: 99,
      x: 0,
      y: 0,
      heading: 0,
    });
    // Tick still bumps so reactive consumers re-run, but no robot
    // appears.
    expect(after.state.tick).toBe(1);
    expect(after.state.robots).toEqual([]);
  });

  it("returns a new snapshot (doesn't mutate the input)", () => {
    const before = emptySnapshot();
    const after = applyEvent(before, {
      kind: "robot-spawned",
      id: 0,
      type: "pusher",
      x: 0,
      y: 0,
    });
    expect(before.state.tick).toBe(0);
    expect(before.state.robots).toEqual([]);
    expect(after).not.toBe(before);
  });
});

describe("robotTypeFromOrdinal", () => {
  it("maps 0 → pusher and 1 → arm", () => {
    expect(robotTypeFromOrdinal(0)).toBe("pusher");
    expect(robotTypeFromOrdinal(1)).toBe("arm");
  });

  it("falls back to pusher for out-of-range ordinals", () => {
    expect(robotTypeFromOrdinal(7)).toBe("pusher");
    expect(robotTypeFromOrdinal(-1)).toBe("pusher");
  });
});
