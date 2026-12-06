import { describe, expect, it } from "vitest";
import {
  connectCable,
  createCircuit,
  fromJSON,
  placeElement,
  toJSON,
  DEVICES,
  type Uuid,
} from "../src/index.js";

function idGen(prefix: string): () => Uuid {
  let i = 0;
  return () => `${prefix}-${i++}`;
}

function buildSample() {
  const g = idGen("s");
  let c = createCircuit();
  ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
  ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
  ({ circuit: c } = connectCable(
    c,
    { element: "s-0", pin: "pos" },
    { element: "s-1", pin: "in+" },
    // battery at (0,0), pos pin local (-30,-40) -> world (-30,-40).
    // pdh at (300,0), in+ local (-120,-270) -> world (180,-270).
    [
      { x: -30, y: -40 },
      { x: 180, y: -40 },
      { x: 180, y: -270 },
    ],
    idGen("c"),
  ));
  return c;
}

describe("serialize", () => {
  it("round-trips: fromJSON(toJSON(c)).circuit deep-equals c", () => {
    const c = buildSample();
    const parsed = fromJSON(toJSON(c), DEVICES);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw new Error("unreachable");
    expect(parsed.circuit).toEqual(c);
    expect(parsed.issues).toEqual([]);
  });

  it("is deterministic: same circuit produces byte-identical JSON across runs", () => {
    const c = buildSample();
    expect(toJSON(c)).toBe(toJSON(c));
  });

  it("produces byte-identical JSON regardless of element insertion order", () => {
    const g1 = idGen("x");
    let a = createCircuit();
    ({ circuit: a } = placeElement(a, "battery", { x: 0, y: 0 }, g1));
    ({ circuit: a } = placeElement(a, "pdh", { x: 300, y: 0 }, g1));

    const g2 = idGen("x");
    let b = createCircuit();
    // Insert in reverse order — same ids reused via same prefix.
    const pdh = placeElement(b, "pdh", { x: 300, y: 0 }, () => "x-1");
    const bat = placeElement(
      pdh.circuit,
      "battery",
      { x: 0, y: 0 },
      () => "x-0",
    );
    b = bat.circuit;

    expect(toJSON(a)).toBe(toJSON(b));
    // Silence unused warnings
    void g2;
  });

  it("rounds waypoint coordinates to one decimal", () => {
    const g = idGen("r");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    ({ circuit: c } = placeElement(c, "pdh", { x: 300, y: 0 }, g));
    ({ circuit: c } = connectCable(
      c,
      { element: "r-0", pin: "pos" },
      { element: "r-1", pin: "in+" },
      [
        { x: 60.123456, y: -20 },
        { x: 200, y: -20 },
      ],
      idGen("c"),
    ));
    const serialized = toJSON(c);
    expect(serialized).toContain('"x": 60.1');
    expect(serialized).not.toContain("60.123");
  });

  it("rejects non-JSON input", () => {
    const r = fromJSON("not json {", DEVICES);
    expect(r.ok).toBe(false);
  });

  it("rejects unsupported versions", () => {
    const r = fromJSON(
      JSON.stringify({ version: 2, elements: {}, cables: {} }),
      DEVICES,
    );
    expect(r.ok).toBe(false);
  });

  it("rejects malformed elements and cables", () => {
    const bad = JSON.stringify({
      version: 1,
      elements: { x: { kind: 123, position: { x: 0, y: 0 }, connections: {} } },
      cables: {},
    });
    const r = fromJSON(bad, DEVICES);
    expect(r.ok).toBe(false);
  });

  it("round-trips flipH, flipV, and config values on elements", () => {
    const g = idGen("f");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "pdh", { x: 0, y: 0 }, g));
    // Set flipH + a config value directly — placeElement defaults
    // don't exercise these fields.
    c = {
      ...c,
      elements: {
        ...c.elements,
        "f-0": {
          ...c.elements["f-0"]!,
          flipH: true,
          flipV: true,
          config: { canId: "7" },
        },
      },
    };
    const json = toJSON(c);
    expect(json).toContain('"flipH": true');
    expect(json).toContain('"flipV": true');
    expect(json).toContain('"canId": "7"');
    const parsed = fromJSON(json, DEVICES);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw new Error("unreachable");
    expect(parsed.circuit.elements["f-0"]!.flipH).toBe(true);
    expect(parsed.circuit.elements["f-0"]!.flipV).toBe(true);
    expect(parsed.circuit.elements["f-0"]!.config).toEqual({ canId: "7" });
  });

  it("omits flipH / flipV when false (keeps on-disk shape lean)", () => {
    const g = idGen("o");
    let c = createCircuit();
    ({ circuit: c } = placeElement(c, "battery", { x: 0, y: 0 }, g));
    const json = toJSON(c);
    expect(json).not.toContain("flipH");
    expect(json).not.toContain("flipV");
  });

  it("returns ok=true with issues when a parseable circuit contains validation errors", () => {
    const parseable = JSON.stringify({
      version: 1,
      elements: {},
      cables: {
        c: {
          left: { element: "missing", pin: "pos" },
          right: { element: "also-missing", pin: "neg" },
          waypoints: [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
          ],
        },
      },
    });
    const r = fromJSON(parseable, DEVICES);
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("unreachable");
    expect(r.issues.some((i) => i.code === "DANGLING_ELEMENT")).toBe(true);
  });
});
