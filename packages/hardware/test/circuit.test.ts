import { describe, expect, it } from "vitest";
import {
  canonicalEndpoints,
  canonicalizeWaypoints,
  connectCable,
  createCircuit,
  moveElement,
  pinWorldPosition,
  placeElement,
  removeCable,
  removeElement,
  shiftCableEndpoint,
  DEVICES,
  type Uuid,
} from "../src/index.js";

function idGen(prefix: string): () => Uuid {
  let i = 0;
  return () => `${prefix}-${i++}`;
}

describe("createCircuit", () => {
  it("returns an empty circuit at version 1", () => {
    const c = createCircuit();
    expect(c).toEqual({ version: 1, elements: {}, cables: {} });
  });
});

describe("placeElement", () => {
  it("adds a new element with an empty connections map", () => {
    const { circuit, id } = placeElement(
      createCircuit(),
      "battery",
      { x: 100, y: 50 },
      idGen("b"),
    );
    expect(id).toBe("b-0");
    expect(circuit.elements[id]).toEqual({
      kind: "battery",
      position: { x: 100, y: 50 },
      config: {},
      connections: {},
    });
  });
});

describe("moveElement", () => {
  it("relocates an existing element", () => {
    const g = idGen("x");
    const { circuit } = placeElement(
      createCircuit(),
      "battery",
      { x: 0, y: 0 },
      g,
    );
    const moved = moveElement(circuit, "x-0", { x: 10, y: 20 });
    expect(moved.elements["x-0"]!.position).toEqual({ x: 10, y: 20 });
  });

  it("no-ops on unknown ids", () => {
    const c = createCircuit();
    expect(moveElement(c, "missing", { x: 1, y: 1 })).toBe(c);
  });

  it("drags attached cable endpoints along with the element", () => {
    const g = idGen("mv");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
    // Straight horizontal connect battery.pos (world 60,-20) to pdh.in+
    // (world 190,-270). Use a Z route to keep validator happy.
    const connect = connectCable(
      c,
      { element: "mv-0", pin: "pos" },
      { element: "mv-1", pin: "in+" },
      [
        { x: 60, y: -20 },
        { x: 190, y: -20 },
        { x: 190, y: -270 },
      ],
      idGen("cbl"),
    );
    c = connect.circuit;
    const cableId = connect.id;

    // Move battery down 40 units. battery.pos world becomes (60, 20).
    // First segment was horizontal (y=-20); dy=40 propagates to the adj
    // intermediate waypoint (190, -20) -> (190, 20).
    const moved = moveElement(c, "mv-0", { x: 0, y: 40 });
    expect(moved.cables[cableId]!.waypoints).toEqual([
      { x: 60, y: 20 },
      { x: 190, y: 20 },
      { x: 190, y: -270 },
    ]);
    // The other endpoint (pdh.in+ world = 190,-270) stays put.
    expect(
      moved.cables[cableId]!.waypoints[
        moved.cables[cableId]!.waypoints.length - 1
      ],
    ).toEqual({ x: 190, y: -270 });
  });

  it("translates every waypoint on a self-cable when the host element moves", () => {
    const g = idGen("sc");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "pdh", { x: 0, y: 0 }, g));
    const connect = connectCable(
      c,
      { element: "sc-0", pin: "out0+" },
      { element: "sc-0", pin: "out1+" },
      [
        { x: 140, y: -186 },
        { x: 200, y: -186 },
        { x: 200, y: -168 },
        { x: -140, y: -168 },
      ],
      idGen("cbl"),
    );
    c = connect.circuit;
    const moved = moveElement(c, "sc-0", { x: 100, y: 50 });
    expect(moved.cables[connect.id]!.waypoints).toEqual([
      { x: 240, y: -136 },
      { x: 300, y: -136 },
      { x: 300, y: -118 },
      { x: -40, y: -118 },
    ]);
  });
});

describe("shiftCableEndpoint", () => {
  it("shifts a 2-waypoint cable along the segment axis without adding an elbow", () => {
    const out = shiftCableEndpoint(
      [
        { x: 0, y: 50 },
        { x: 100, y: 50 },
      ],
      "left",
      20,
      0,
    );
    expect(out).toEqual([
      { x: 20, y: 50 },
      { x: 100, y: 50 },
    ]);
  });

  it("inserts an elbow on a 2-waypoint cable when the move breaks orthogonality", () => {
    const out = shiftCableEndpoint(
      [
        { x: 0, y: 50 },
        { x: 100, y: 50 },
      ],
      "left",
      0,
      20,
    );
    expect(out).toEqual([
      { x: 0, y: 70 },
      { x: 0, y: 50 },
      { x: 100, y: 50 },
    ]);
  });

  it("repairs orthogonality by shifting the adjacent intermediate on a 3+ waypoint cable", () => {
    const out = shiftCableEndpoint(
      [
        { x: 0, y: 50 },
        { x: 100, y: 50 },
        { x: 100, y: 200 },
      ],
      "left",
      30,
      20,
    );
    expect(out).toEqual([
      { x: 30, y: 70 },
      { x: 100, y: 70 },
      { x: 100, y: 200 },
    ]);
  });
});

describe("connectCable", () => {
  it("creates a cable and registers it on both element endpoints", () => {
    const g = idGen("e");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
    const cableGen = idGen("c");
    const { circuit, id } = connectCable(
      c,
      { element: "e-0", pin: "pos" },
      { element: "e-1", pin: "in+" },
      [
        { x: 60, y: -20 },
        { x: 200, y: -20 },
        { x: 200, y: -20 },
      ],
      cableGen,
    );
    expect(id).toBe("c-0");
    const cable = circuit.cables[id]!;
    expect(cable.left).toEqual({ element: "e-0", pin: "pos" });
    expect(cable.right).toEqual({ element: "e-1", pin: "in+" });
    expect(cable.waypoints).toEqual([
      { x: 60, y: -20 },
      { x: 200, y: -20 },
    ]);
    expect(circuit.elements["e-0"]!.connections.pos).toEqual([id]);
    expect(circuit.elements["e-1"]!.connections["in+"]).toEqual([id]);
  });

  it("swaps endpoints when caller passes non-canonical order and reverses waypoints", () => {
    const g = idGen("z");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
    const cableGen = idGen("c");
    const { circuit, id } = connectCable(
      c,
      { element: "z-1", pin: "in+" },
      { element: "z-0", pin: "pos" },
      [
        { x: 200, y: -20 },
        { x: 60, y: -20 },
      ],
      cableGen,
    );
    const cable = circuit.cables[id]!;
    expect(cable.left.element).toBe("z-0");
    expect(cable.right.element).toBe("z-1");
    expect(cable.waypoints).toEqual([
      { x: 60, y: -20 },
      { x: 200, y: -20 },
    ]);
  });

  it("fan-out: a single pin can host multiple cable ids", () => {
    const g = idGen("f");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 200, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 400, y: 0 }, g));
    const cableGen = idGen("c");
    ({ circuit: c } = connectCable(
      c,
      { element: "f-0", pin: "pos" },
      { element: "f-1", pin: "in+" },
      [
        { x: 60, y: -20 },
        { x: 100, y: -20 },
      ],
      cableGen,
    ));
    ({ circuit: c } = connectCable(
      c,
      { element: "f-0", pin: "pos" },
      { element: "f-2", pin: "in+" },
      [
        { x: 60, y: -20 },
        { x: 300, y: -20 },
      ],
      cableGen,
    ));
    expect(c.elements["f-0"]!.connections.pos).toEqual(["c-0", "c-1"]);
  });
});

describe("removeCable", () => {
  it("detaches the cable from both element pin lists and deletes the cable entry", () => {
    const g = idGen("r");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
    const cableGen = idGen("c");
    let cableId: Uuid;
    ({ circuit: c, id: cableId } = connectCable(
      c,
      { element: "r-0", pin: "pos" },
      { element: "r-1", pin: "in+" },
      [
        { x: 60, y: -20 },
        { x: 200, y: -20 },
      ],
      cableGen,
    ));
    const after = removeCable(c, cableId);
    expect(after.cables).toEqual({});
    expect(after.elements["r-0"]!.connections).toEqual({});
    expect(after.elements["r-1"]!.connections).toEqual({});
  });

  it("no-ops on unknown cable ids", () => {
    const c = createCircuit();
    expect(removeCable(c, "missing")).toBe(c);
  });
});

describe("removeElement", () => {
  it("cascades: removes the element and every cable attached to it", () => {
    const g = idGen("d");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 200, y: 0 }, g));
    ({ circuit: c } = placeElement(
      c,
      "pwm-motor-controller",
      { x: 400, y: 0 },
      g,
    ));
    const cableGen = idGen("c");
    ({ circuit: c } = connectCable(
      c,
      { element: "d-0", pin: "pos" },
      { element: "d-1", pin: "in+" },
      [
        { x: 60, y: -20 },
        { x: 100, y: -20 },
      ],
      cableGen,
    ));
    ({ circuit: c } = connectCable(
      c,
      { element: "d-1", pin: "out0+" },
      { element: "d-2", pin: "pwr+" },
      [
        { x: 300, y: -50 },
        { x: 330, y: -20 },
      ],
      cableGen,
    ));
    const after = removeElement(c, "d-1");
    expect(after.elements["d-1"]).toBeUndefined();
    expect(Object.keys(after.cables)).toEqual([]);
    expect(after.elements["d-0"]!.connections).toEqual({});
    expect(after.elements["d-2"]!.connections).toEqual({});
  });
});

describe("canonicalEndpoints", () => {
  it("returns inputs as-is when a <= b", () => {
    const r = canonicalEndpoints(
      { element: "a", pin: "x" },
      { element: "b", pin: "y" },
    );
    expect(r.swapped).toBe(false);
    expect(r.left.element).toBe("a");
  });

  it("swaps when a > b by element id", () => {
    const r = canonicalEndpoints(
      { element: "b", pin: "x" },
      { element: "a", pin: "y" },
    );
    expect(r.swapped).toBe(true);
    expect(r.left.element).toBe("a");
  });

  it("tie-breaks by pin id when elements match", () => {
    const r = canonicalEndpoints(
      { element: "a", pin: "z" },
      { element: "a", pin: "b" },
    );
    expect(r.swapped).toBe(true);
    expect(r.left.pin).toBe("b");
  });
});

describe("canonicalizeWaypoints", () => {
  it("drops zero-length segments (consecutive identical points)", () => {
    const out = canonicalizeWaypoints([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]);
    expect(out).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]);
  });

  it("collapses collinear horizontal segments", () => {
    const out = canonicalizeWaypoints([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 5 },
    ]);
    expect(out).toEqual([
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 5 },
    ]);
  });

  it("preserves bends", () => {
    const wp = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
    ];
    expect(canonicalizeWaypoints(wp)).toEqual(wp);
  });
});

describe("pinWorldPosition", () => {
  it("adds the element position to the pin's local offset", () => {
    const g = idGen("p");
    const { circuit } = placeElement(
      createCircuit(),
      "battery",
      { x: 100, y: 50 },
      g,
    );
    const pos = pinWorldPosition(circuit, DEVICES, {
      element: "p-0",
      pin: "pos",
    });
    // Battery at (100, 50) world, pin.pos local (-30, -40).
    expect(pos).toEqual({ x: 70, y: 10 });
  });

  it("returns undefined for unknown element / pin", () => {
    const c = createCircuit();
    expect(
      pinWorldPosition(c, DEVICES, { element: "x", pin: "pos" }),
    ).toBeUndefined();
  });
});
