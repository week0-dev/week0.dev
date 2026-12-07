import type { Circuit, PinId, Uuid, WorldPosition } from "./types.js";
import {
  connectCable,
  createCircuit,
  pinWorldPosition,
  placeElementWithDefaults,
} from "./circuit.js";
import { DEVICES } from "./registry.js";

/**
 * Seeded fixtures for stories and tests. All helpers use stable
 * monotonic ids (`element-N`, `cable-N`) so the resulting Circuit
 * round-trips to the same JSON across runs — useful for snapshot tests
 * later.
 */

/**
 * Basic drivetrain: battery → PDH → motor controller → DC motor, with
 * a systemcore idle on the CAN bus. Exercises every v0 device kind and
 * demonstrates orthogonal cable routing with both single-segment and
 * multi-segment wires. Waypoints are computed from `pinWorldPosition`
 * so the fixture never fires `ENDPOINT_OFFSET` warnings when devices
 * move in the registry.
 */
export function basicDrivetrain(): Circuit {
  let circuit = createCircuit();

  let next = 0;
  const elementId = (): Uuid => `element-${next++}`;

  let cableNext = 0;
  const cableId = (): Uuid => `cable-${cableNext++}`;

  let bat: Uuid;
  let pdh: Uuid;
  let mc: Uuid;
  let dc: Uuid;
  let rio: Uuid;

  // Layout accommodates the tall PDH (540 units high). Battery sits
  // left of PDH; motor controller + DC motor sit right of PDH at the
  // y-level of PDH channel 0's output; RoboRIO sits below.
  ({ circuit, id: bat } = placeElementWithDefaults(
    circuit,
    DEVICES,
    "battery",
    { x: -500, y: 0 },
    elementId,
  ));
  ({ circuit, id: pdh } = placeElementWithDefaults(
    circuit,
    DEVICES,
    "pdh",
    { x: -150, y: 0 },
    elementId,
  ));
  ({ circuit, id: mc } = placeElementWithDefaults(
    circuit,
    DEVICES,
    "pwm-motor-controller",
    { x: 200, y: -180 },
    elementId,
  ));
  ({ circuit, id: dc } = placeElementWithDefaults(
    circuit,
    DEVICES,
    "dc-motor",
    { x: 400, y: -180 },
    elementId,
  ));
  ({ circuit, id: rio } = placeElementWithDefaults(
    circuit,
    DEVICES,
    "systemcore-simple",
    { x: -150, y: 400 },
    elementId,
  ));

  const wire = (
    a: PinId,
    b: PinId,
    routeThrough: (from: WorldPosition, to: WorldPosition) => WorldPosition[],
  ) => {
    const fromPos = pinWorldPosition(circuit, DEVICES, a)!;
    const toPos = pinWorldPosition(circuit, DEVICES, b)!;
    ({ circuit } = connectCable(
      circuit,
      a,
      b,
      [fromPos, ...routeThrough(fromPos, toPos), toPos],
      cableId,
    ));
  };

  // battery.pos (right edge, y=-20) -> pdh.in+ (top edge, y=-270).
  // Z-route: horizontal from battery east, then vertical up into PDH.
  wire(
    { element: bat, pin: "pos" },
    { element: pdh, pin: "in+" },
    (from, to) => [{ x: to.x, y: from.y }],
  );
  wire(
    { element: bat, pin: "neg" },
    { element: pdh, pin: "in-" },
    (from, to) => [{ x: to.x, y: from.y }],
  );

  // pdh.out0+ / out0- are channel 0 on the right edge of the PDH, at
  // y = -186 / -174 world. Motor controller sits at y=-180, pwr+ at
  // local (-70, -20) = world (130, -200). Two elbows per wire to drop
  // from the PDH output y onto the MC pwr y and travel east.
  wire(
    { element: pdh, pin: "out0+" },
    { element: mc, pin: "pwr+" },
    (from, to) => [{ x: to.x, y: from.y }],
  );
  wire(
    { element: pdh, pin: "out0-" },
    { element: mc, pin: "pwr-" },
    (from, to) => [{ x: to.x, y: from.y }],
  );

  // motor-controller.m+/m- (right) -> dc-motor.m+/m- (left). MC pins are
  // slightly higher (±30) than DC pins (±20), so each needs one elbow.
  wire({ element: mc, pin: "m+" }, { element: dc, pin: "m+" }, (from, to) => [
    { x: to.x, y: from.y },
  ]);
  wire({ element: mc, pin: "m-" }, { element: dc, pin: "m-" }, (from, to) => [
    { x: to.x, y: from.y },
  ]);

  // RoboRIO CAN (bottom of its body) -> PDH CAN (top of its body).
  // Different columns and far apart in y — Z with the mid-stem on a
  // horizontal channel below the RoboRIO. Both run through the same
  // channel y-levels for a tidy bundled look.
  const canMidY = 520;
  wire(
    { element: rio, pin: "can-h-out" },
    { element: pdh, pin: "can-h-in" },
    (from, to) => [
      { x: from.x, y: canMidY },
      { x: to.x, y: canMidY },
    ],
  );
  wire(
    { element: rio, pin: "can-l-out" },
    { element: pdh, pin: "can-l-in" },
    (from, to) => [
      { x: from.x, y: canMidY },
      { x: to.x, y: canMidY },
    ],
  );

  return circuit;
}
