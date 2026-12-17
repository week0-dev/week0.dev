import { describe, expect, it } from "vitest";
import {
  connectCable,
  createCircuit,
  placeElement,
  validateCircuit,
  validateDeviceConfiguration,
  validateDeviceRegistry,
  DEVICES,
  type Circuit,
  type Uuid,
} from "../src/index.js";

function idGen(prefix: string): () => Uuid {
  let i = 0;
  return () => `${prefix}-${i++}`;
}

describe("validateDeviceRegistry", () => {
  it("shipped registry is clean", () => {
    expect(validateDeviceRegistry(DEVICES)).toEqual([]);
  });

  it("flags duplicate pin ids on a bad configuration", () => {
    const issues = validateDeviceConfiguration({
      kind: "battery",
      displayName: "Battery",
      size: { width: 100, height: 100 },
      pins: [
        { id: "pos", position: { x: 0, y: 0 }, kind: "power" },
        { id: "pos", position: { x: 0, y: 10 }, kind: "power" },
      ],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]!.code).toBe("DUPLICATE_PIN_ID");
  });
});

describe("validateCircuit", () => {
  it("empty circuit produces no issues", () => {
    expect(validateCircuit(createCircuit(), DEVICES)).toEqual([]);
  });

  it("a well-formed circuit produces no issues", () => {
    const g = idGen("w");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
    // battery at (0,0), pos pin local (-30,-40) -> world (-30,-40).
    // pdh at (300,0), in+ local (-120,-270) -> world (180,-270).
    ({ circuit: c } = connectCable(
      c,
      { element: "w-0", pin: "pos" },
      { element: "w-1", pin: "in+" },
      [
        { x: -30, y: -40 },
        { x: 180, y: -40 },
        { x: 180, y: -270 },
      ],
      idGen("c"),
    ));
    expect(validateCircuit(c, DEVICES)).toEqual([]);
  });

  it("flags unknown element kind", () => {
    const circuit: Circuit = {
      version: 1,
      elements: {
        bad: {
          kind: "unobtanium" as "battery",
          position: { x: 0, y: 0 },
          config: {},
          connections: {},
        },
      },
      cables: {},
    };
    const codes = validateCircuit(circuit, DEVICES).map((i) => i.code);
    expect(codes).toContain("UNKNOWN_KIND");
  });

  it("flags a cable referencing a missing element", () => {
    const circuit: Circuit = {
      version: 1,
      elements: {},
      cables: {
        c1: {
          left: { element: "ghost-a", pin: "pos" },
          right: { element: "ghost-b", pin: "neg" },
          waypoints: [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
          ],
        },
      },
    };
    const codes = validateCircuit(circuit, DEVICES).map((i) => i.code);
    expect(codes).toEqual(
      expect.arrayContaining(["DANGLING_ELEMENT", "DANGLING_ELEMENT"]),
    );
  });

  it("flags unknown pin id", () => {
    const g = idGen("u");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 200, y: 0 }, g));
    // Forge a cable referencing a nonexistent pin, bypassing connectCable
    const forged: Circuit = {
      ...c,
      cables: {
        bad: {
          left: { element: "u-0", pin: "pos" },
          right: { element: "u-1", pin: "doesnt-exist" },
          waypoints: [
            { x: 60, y: -20 },
            { x: 100, y: -20 },
          ],
        },
      },
      elements: {
        ...c.elements,
        "u-0": {
          ...c.elements["u-0"]!,
          connections: { pos: ["bad"] },
        },
        "u-1": {
          ...c.elements["u-1"]!,
          connections: { "doesnt-exist": ["bad"] },
        },
      },
    };
    const codes = validateCircuit(forged, DEVICES).map((i) => i.code);
    expect(codes).toContain("UNKNOWN_PIN");
  });

  it("flags self-connection", () => {
    const g = idGen("s");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    const circuit: Circuit = {
      ...c,
      cables: {
        loop: {
          left: { element: "s-0", pin: "pos" },
          right: { element: "s-0", pin: "pos" },
          waypoints: [
            { x: 60, y: -20 },
            { x: 60, y: -20 },
          ],
        },
      },
      elements: {
        "s-0": {
          ...c.elements["s-0"]!,
          connections: { pos: ["loop", "loop"] },
        },
      },
    };
    const codes = validateCircuit(circuit, DEVICES).map((i) => i.code);
    expect(codes).toContain("SELF_CONNECTION");
  });

  it("flags non-orthogonal segments", () => {
    const g = idGen("o");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
    const circuit: Circuit = {
      ...c,
      cables: {
        diag: {
          left: { element: "o-0", pin: "pos" },
          right: { element: "o-1", pin: "in+" },
          waypoints: [
            { x: 60, y: -20 },
            { x: 150, y: 30 }, // diagonal!
            { x: 200, y: -20 },
          ],
        },
      },
      elements: {
        ...c.elements,
        "o-0": { ...c.elements["o-0"]!, connections: { pos: ["diag"] } },
        "o-1": { ...c.elements["o-1"]!, connections: { "in+": ["diag"] } },
      },
    };
    const codes = validateCircuit(circuit, DEVICES).map((i) => i.code);
    expect(codes).toContain("NON_ORTHOGONAL_SEGMENT");
  });

  it("flags short waypoints (< 2)", () => {
    const g = idGen("sw");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    const circuit: Circuit = {
      ...c,
      cables: {
        stub: {
          left: { element: "sw-0", pin: "pos" },
          right: { element: "sw-0", pin: "neg" },
          waypoints: [{ x: 60, y: -20 }],
        },
      },
      elements: {
        "sw-0": {
          ...c.elements["sw-0"]!,
          connections: { pos: ["stub"], neg: ["stub"] },
        },
      },
    };
    const codes = validateCircuit(circuit, DEVICES).map((i) => i.code);
    expect(codes).toContain("SHORT_WAYPOINTS");
  });

  it("flags non-canonical endpoint order", () => {
    const g = idGen("n");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
    const circuit: Circuit = {
      ...c,
      cables: {
        reversed: {
          left: { element: "n-1", pin: "in+" },
          right: { element: "n-0", pin: "pos" },
          waypoints: [
            { x: 200, y: -20 },
            { x: 60, y: -20 },
          ],
        },
      },
      elements: {
        ...c.elements,
        "n-0": { ...c.elements["n-0"]!, connections: { pos: ["reversed"] } },
        "n-1": { ...c.elements["n-1"]!, connections: { "in+": ["reversed"] } },
      },
    };
    const codes = validateCircuit(circuit, DEVICES).map((i) => i.code);
    expect(codes).toContain("NON_CANONICAL_ORDER");
  });

  it("flags pin kind mismatch as a warning (not error)", () => {
    const g = idGen("m");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
    // Connect battery.pos (power) to pdh.in- (ground) - same gauge world,
    // different kinds.
    ({ circuit: c } = connectCable(
      c,
      { element: "m-0", pin: "pos" },
      { element: "m-1", pin: "in-" },
      [
        { x: 60, y: -20 },
        { x: 200, y: -20 },
        { x: 200, y: 20 },
      ],
      idGen("c"),
    ));
    const issues = validateCircuit(c, DEVICES);
    const kinds = issues.find((i) => i.code === "PIN_KIND_MISMATCH");
    expect(kinds).toBeDefined();
    expect(kinds!.severity).toBe("warning");
  });

  it("flags asymmetric connection when the element's list doesn't list the cable", () => {
    const g = idGen("a");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
    const circuit: Circuit = {
      ...c,
      cables: {
        lonely: {
          left: { element: "a-0", pin: "pos" },
          right: { element: "a-1", pin: "in+" },
          waypoints: [
            { x: 60, y: -20 },
            { x: 200, y: -20 },
          ],
        },
      },
      // Elements' connections maps intentionally left empty
    };
    const codes = validateCircuit(circuit, DEVICES).map((i) => i.code);
    expect(codes).toContain("ASYMMETRIC_CONNECTION");
  });

  it("flags orphaned connection when an element lists a non-existent cable", () => {
    const g = idGen("op");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    const circuit: Circuit = {
      ...c,
      elements: {
        "op-0": {
          ...c.elements["op-0"]!,
          connections: { pos: ["ghost-cable"] },
        },
      },
    };
    const codes = validateCircuit(circuit, DEVICES).map((i) => i.code);
    expect(codes).toContain("ORPHANED_CONNECTION");
  });

  it("flags endpoint offset as a warning when waypoint doesn't match pin world pos", () => {
    const g = idGen("eo");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
    const circuit: Circuit = {
      ...c,
      cables: {
        shifted: {
          left: { element: "eo-0", pin: "pos" },
          right: { element: "eo-1", pin: "in+" },
          waypoints: [
            { x: 999, y: 999 }, // nowhere near battery.pos world pos (60,-20)
            { x: 200, y: -20 },
          ],
        },
      },
      elements: {
        ...c.elements,
        "eo-0": { ...c.elements["eo-0"]!, connections: { pos: ["shifted"] } },
        "eo-1": { ...c.elements["eo-1"]!, connections: { "in+": ["shifted"] } },
      },
    };
    const off = validateCircuit(circuit, DEVICES).find(
      (i) => i.code === "ENDPOINT_OFFSET",
    );
    expect(off).toBeDefined();
    expect(off!.severity).toBe("warning");
  });
});
