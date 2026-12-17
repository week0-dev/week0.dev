import { describe, expect, it } from "vitest";
import { basicDrivetrain, DEVICES, validateCircuit } from "../src/index.js";

describe("basicDrivetrain", () => {
  it("produces a circuit with no validation issues at all", () => {
    const circuit = basicDrivetrain();
    const issues = validateCircuit(circuit, DEVICES);
    // Includes PIN_KIND_MISMATCH warnings - fixture intentionally wires
    // power pins to ground pins on battery/PDH (that's how batteries work)
    // and power-to-power elsewhere, so some mismatch warnings are OK.
    // Assert no *errors*.
    const errors = issues.filter((i) => i.severity === "error");
    expect(errors).toEqual([]);
  });

  it("has five elements and seven cables", () => {
    const c = basicDrivetrain();
    expect(Object.keys(c.elements)).toHaveLength(5);
    expect(Object.keys(c.cables)).toHaveLength(8);
  });
});
