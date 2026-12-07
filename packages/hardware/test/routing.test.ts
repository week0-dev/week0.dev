import { describe, expect, it } from "vitest";
import {
  avoidReady,
  basicDrivetrain,
  connectCable,
  createCircuit,
  DEVICES,
  loadAvoid,
  pinWorldPosition,
  placeElement,
  routeCircuit,
  validateCircuit,
  type Uuid,
} from "../src/index.js";

// pnpm installs libavoid-js into packages/hardware/node_modules, where
// Node 18+'s fetch can load the WASM directly via a file:// URL.
const wasmUrl = new URL(
  "../node_modules/libavoid-js/dist/libavoid.wasm",
  import.meta.url,
).href;

describe("routing", () => {
  it("loadAvoid resolves and avoidReady is true after", async () => {
    await loadAvoid(wasmUrl);
    expect(avoidReady()).toBe(true);
  });

  it("routeCircuit on basicDrivetrain produces a valid orthogonal circuit", async () => {
    const seed = basicDrivetrain();
    const routed = await routeCircuit(seed, DEVICES, wasmUrl);

    // Same cables, same endpoints — only waypoints rewritten.
    expect(Object.keys(routed.cables).sort()).toEqual(
      Object.keys(seed.cables).sort(),
    );
    for (const cableId of Object.keys(routed.cables)) {
      expect(routed.cables[cableId]!.left).toEqual(seed.cables[cableId]!.left);
      expect(routed.cables[cableId]!.right).toEqual(
        seed.cables[cableId]!.right,
      );
    }

    // No structural errors.
    const issues = validateCircuit(routed, DEVICES);
    const errors = issues.filter((i) => i.severity === "error");
    expect(errors).toEqual([]);
  });

  it("every routed segment is orthogonal", async () => {
    const routed = await routeCircuit(basicDrivetrain(), DEVICES, wasmUrl);
    for (const cable of Object.values(routed.cables)) {
      for (let i = 0; i < cable.waypoints.length - 1; i++) {
        const a = cable.waypoints[i]!;
        const b = cable.waypoints[i + 1]!;
        const orthogonal = a.x === b.x || a.y === b.y;
        expect(
          orthogonal,
          `cable has non-orthogonal segment (${a.x},${a.y})->(${b.x},${b.y})`,
        ).toBe(true);
      }
    }
  });

  it("endpoint waypoints match pin world positions exactly", async () => {
    const seed = basicDrivetrain();
    const routed = await routeCircuit(seed, DEVICES, wasmUrl);
    for (const cable of Object.values(routed.cables)) {
      const leftWorld = pinWorldPosition(routed, DEVICES, cable.left)!;
      const rightWorld = pinWorldPosition(routed, DEVICES, cable.right)!;
      expect(cable.waypoints[0]).toEqual(leftWorld);
      expect(cable.waypoints[cable.waypoints.length - 1]).toEqual(rightWorld);
    }
  });

  it("first segment from a pin runs along the pin's side axis (static stub)", async () => {
    const routed = await routeCircuit(basicDrivetrain(), DEVICES, wasmUrl);
    for (const cable of Object.values(routed.cables)) {
      // Lookup the pin side on each end's device
      const leftEl = routed.elements[cable.left.element]!;
      const leftDef = DEVICES[leftEl.kind]!;
      const leftPin = leftDef.pins.find((p) => p.id === cable.left.pin)!;
      const a = cable.waypoints[0]!;
      const b = cable.waypoints[1]!;
      if (leftPin.side === "left" || leftPin.side === "right") {
        // Horizontal stub: y stays, x moves
        expect(a.y).toBe(b.y);
      } else if (leftPin.side === "top" || leftPin.side === "bottom") {
        // Vertical stub: x stays, y moves
        expect(a.x).toBe(b.x);
      }
    }
  });

  it("nudges two cables that would otherwise share a channel", async () => {
    // Battery → PDH on in+ AND in- with side=left on both. The natural
    // libavoid route would send both wires through nearly the same
    // horizontal channel; nudging must offset them so no two cables
    // share a long parallel segment.
    const routed = await routeCircuit(basicDrivetrain(), DEVICES, wasmUrl);
    const batteryIn = Object.entries(routed.cables)
      .filter(
        ([, c]) =>
          routed.elements[c.left.element]?.kind === "battery" ||
          routed.elements[c.right.element]?.kind === "battery",
      )
      .map(([, c]) => c);
    expect(batteryIn.length).toBeGreaterThanOrEqual(2);
    // Look for any pair of cables sharing a segment of length >= 20
    // (would indicate they're running on top of each other).
    const segments = batteryIn.flatMap((c) =>
      c.waypoints.slice(0, -1).map((a, i) => ({ a, b: c.waypoints[i + 1]! })),
    );
    for (let i = 0; i < segments.length; i++) {
      for (let j = i + 1; j < segments.length; j++) {
        const s = segments[i]!;
        const t = segments[j]!;
        const horizontal = s.a.y === s.b.y && t.a.y === t.b.y;
        const vertical = s.a.x === s.b.x && t.a.x === t.b.x;
        if (horizontal && s.a.y === t.a.y) {
          // Same horizontal channel — compute overlap
          const [sMinX, sMaxX] = [
            Math.min(s.a.x, s.b.x),
            Math.max(s.a.x, s.b.x),
          ];
          const [tMinX, tMaxX] = [
            Math.min(t.a.x, t.b.x),
            Math.max(t.a.x, t.b.x),
          ];
          const overlap = Math.max(
            0,
            Math.min(sMaxX, tMaxX) - Math.max(sMinX, tMinX),
          );
          expect(
            overlap,
            `two cables share horizontal channel at y=${s.a.y} over ${overlap} units`,
          ).toBeLessThan(20);
        }
        if (vertical && s.a.x === t.a.x) {
          const [sMinY, sMaxY] = [
            Math.min(s.a.y, s.b.y),
            Math.max(s.a.y, s.b.y),
          ];
          const [tMinY, tMaxY] = [
            Math.min(t.a.y, t.b.y),
            Math.max(t.a.y, t.b.y),
          ];
          const overlap = Math.max(
            0,
            Math.min(sMaxY, tMaxY) - Math.max(sMinY, tMinY),
          );
          expect(
            overlap,
            `two cables share vertical channel at x=${s.a.x} over ${overlap} units`,
          ).toBeLessThan(20);
        }
      }
    }
  });

  it("deterministic: same circuit produces same routes across calls", async () => {
    const seed = basicDrivetrain();
    const a = await routeCircuit(seed, DEVICES, wasmUrl);
    const b = await routeCircuit(seed, DEVICES, wasmUrl);
    for (const cableId of Object.keys(a.cables)) {
      expect(b.cables[cableId]!.waypoints).toEqual(
        a.cables[cableId]!.waypoints,
      );
    }
  });

  it("no-op on an empty circuit", async () => {
    const empty = createCircuit();
    const routed = await routeCircuit(empty, DEVICES, wasmUrl);
    expect(routed.cables).toEqual({});
    expect(routed.elements).toEqual({});
  });

  it("handles a tiny two-device circuit", async () => {
    let c = createCircuit();
    const idGen = ((): (() => Uuid) => {
      let i = 0;
      return () => `e-${i++}`;
    })();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, idGen));
    ({ circuit: c } = placeElement(c, "dc-motor", { x: 400, y: 0 }, idGen));
    const batPos = pinWorldPosition(c, DEVICES, {
      element: "e-0",
      pin: "pos",
    })!;
    const motorPos = pinWorldPosition(c, DEVICES, {
      element: "e-1",
      pin: "m+",
    })!;
    ({ circuit: c } = connectCable(
      c,
      { element: "e-0", pin: "pos" },
      { element: "e-1", pin: "m+" },
      [batPos, motorPos],
      (() => {
        let i = 0;
        return () => `cable-${i++}`;
      })(),
    ));
    const routed = await routeCircuit(c, DEVICES, wasmUrl);
    const cable = Object.values(routed.cables)[0]!;
    expect(cable.waypoints.length).toBeGreaterThanOrEqual(2);
    expect(cable.waypoints[0]).toEqual(batPos);
    expect(cable.waypoints[cable.waypoints.length - 1]).toEqual(motorPos);
  });
});
