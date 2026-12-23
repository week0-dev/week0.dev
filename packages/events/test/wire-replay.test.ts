import { describe, it, expect } from "vitest";
import {
  ManualClock,
  NullFileSink,
  ReplayEngine,
  type ReplayEvent,
  type WireSink,
} from "../src/index";

/** Builds a minimal stream with one init + wire snapshots at t=100/200/300
 *  and view events at t=50/250. Enough to exercise forward seek, backward
 *  seek, and "no event yet" fallback. */
function makeWireStream(): ReplayEvent[] {
  return [
    { t: 0, type: "init", files: {}, activeFile: "" },
    { t: 50, type: "wire:set-view", view: { x: 0, y: 0, w: 1000, h: 1000 } },
    { t: 100, type: "wire:set-circuit", circuit: "A" },
    { t: 200, type: "wire:set-circuit", circuit: "B" },
    { t: 250, type: "wire:set-view", view: { x: 100, y: 100, w: 500, h: 500 } },
    { t: 300, type: "wire:set-circuit", circuit: "C" },
  ];
}

function makeRecordingSink(): WireSink & {
  circuits: string[];
  views: { x: number; y: number; w: number; h: number }[];
} {
  const circuits: string[] = [];
  const views: { x: number; y: number; w: number; h: number }[] = [];
  return {
    circuits,
    views,
    setCircuit: (json) => circuits.push(json),
    setView: (v) => views.push(v),
  };
}

describe("ReplayEngine wireSink dispatch", () => {
  it("seeking forward applies the latest wire:set-circuit and wire:set-view", () => {
    const events = makeWireStream();
    const clock = new ManualClock();
    const wireSink = makeRecordingSink();
    new ReplayEngine({
      events,
      sink: new NullFileSink(),
      clock,
      wireSink,
    });
    clock.update(250);
    expect(wireSink.circuits).toEqual(["B"]);
    expect(wireSink.views[wireSink.views.length - 1]).toEqual({
      x: 100,
      y: 100,
      w: 500,
      h: 500,
    });
  });

  it("does not call the sink when nothing changed between ticks", () => {
    const events = makeWireStream();
    const clock = new ManualClock();
    const wireSink = makeRecordingSink();
    new ReplayEngine({
      events,
      sink: new NullFileSink(),
      clock,
      wireSink,
    });
    clock.update(120);
    clock.update(150); // no new events between 120 and 150
    expect(wireSink.circuits).toEqual(["A"]); // one call, not two
  });

  it("seeking backward replays the earlier snapshot (pure lookup, no auto-routing)", () => {
    const events = makeWireStream();
    const clock = new ManualClock();
    const wireSink = makeRecordingSink();
    new ReplayEngine({
      events,
      sink: new NullFileSink(),
      clock,
      wireSink,
    });
    clock.update(350); // past the end
    clock.update(150); // scrub back
    expect(wireSink.circuits).toEqual(["C", "A"]);
  });

  it("does not call sink before the first event of each kind", () => {
    const events = makeWireStream();
    const clock = new ManualClock();
    const wireSink = makeRecordingSink();
    new ReplayEngine({
      events,
      sink: new NullFileSink(),
      clock,
      wireSink,
    });
    clock.update(25); // before any wire event
    expect(wireSink.circuits).toEqual([]);
    expect(wireSink.views).toEqual([]);
  });

  it("is a no-op when wireSink is absent", () => {
    const events = makeWireStream();
    const clock = new ManualClock();
    // Just ensure no crash - engine still processes the file-sink path.
    const engine = new ReplayEngine({
      events,
      sink: new NullFileSink(),
      clock,
    });
    clock.update(350);
    expect(engine.currentMs()).toBeLessThanOrEqual(350);
  });
});
