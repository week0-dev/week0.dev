import type {
  Cable,
  Circuit,
  DeviceConfiguration,
  DeviceRegistry,
  HardwareKind,
  PinKind,
  Uuid,
  WorldPosition,
} from "./types.js";

/**
 * Structured validation output. Pure data - no UI, no formatting, no
 * i18n. Consumers decide how to render.
 *
 * `severity: "error"` = structural violation. The circuit is malformed
 * in a way that breaks invariants (dangling refs, broken symmetry,
 * non-orthogonal segments). Don't trust the circuit until fixed.
 *
 * `severity: "warning"` = semantic concern that doesn't corrupt the
 * data model. Pin kind mismatches, endpoint anchor drift. The circuit
 * still round-trips cleanly.
 */
export type Issue =
  // --- device-configuration level (no Circuit needed) ---
  | {
      severity: "error";
      code: "DUPLICATE_PIN_ID";
      kind: HardwareKind;
      pin: string;
      message: string;
    }
  // --- element level ---
  | {
      severity: "error";
      code: "UNKNOWN_KIND";
      element: Uuid;
      kind: string;
      message: string;
    }
  | {
      severity: "error";
      code: "ORPHANED_CONNECTION";
      element: Uuid;
      pin: string;
      cable: Uuid;
      message: string;
    }
  // --- cable structural ---
  | {
      severity: "error";
      code: "DANGLING_ELEMENT";
      cable: Uuid;
      endpoint: "left" | "right";
      message: string;
    }
  | {
      severity: "error";
      code: "UNKNOWN_PIN";
      cable: Uuid;
      endpoint: "left" | "right";
      pin: string;
      message: string;
    }
  | {
      severity: "error";
      code: "SELF_CONNECTION";
      cable: Uuid;
      message: string;
    }
  | {
      severity: "error";
      code: "SHORT_WAYPOINTS";
      cable: Uuid;
      length: number;
      message: string;
    }
  | {
      severity: "error";
      code: "NON_ORTHOGONAL_SEGMENT";
      cable: Uuid;
      segmentIndex: number;
      message: string;
    }
  | {
      severity: "error";
      code: "NON_CANONICAL_ORDER";
      cable: Uuid;
      message: string;
    }
  | {
      severity: "error";
      code: "ASYMMETRIC_CONNECTION";
      cable: Uuid;
      endpoint: "left" | "right";
      message: string;
    }
  // --- semantic (warnings) ---
  | {
      severity: "warning";
      code: "ENDPOINT_OFFSET";
      cable: Uuid;
      endpoint: "left" | "right";
      expected: WorldPosition;
      actual: WorldPosition;
      message: string;
    }
  | {
      severity: "warning";
      code: "PIN_KIND_MISMATCH";
      cable: Uuid;
      leftKind: PinKind;
      rightKind: PinKind;
      message: string;
    }
  | {
      severity: "warning";
      code: "CAN_ID_CONFLICT";
      kind: HardwareKind;
      canId: string;
      elements: Uuid[];
      message: string;
    };

export type IssueCode = Issue["code"];

const ENDPOINT_EPSILON = 0.5;

export function validateDeviceConfiguration(def: DeviceConfiguration): Issue[] {
  const issues: Issue[] = [];
  const seen = new Set<string>();
  for (const pin of def.pins) {
    if (seen.has(pin.id)) {
      issues.push({
        severity: "error",
        code: "DUPLICATE_PIN_ID",
        kind: def.kind,
        pin: pin.id,
        message: `Device "${def.kind}" declares pin id "${pin.id}" more than once`,
      });
    }
    seen.add(pin.id);
  }
  return issues;
}

export function validateDeviceRegistry(registry: DeviceRegistry): Issue[] {
  return Object.values(registry).flatMap(validateDeviceConfiguration);
}

export function validateCircuit(
  circuit: Circuit,
  registry: DeviceRegistry,
): Issue[] {
  const issues: Issue[] = [];

  for (const [id, el] of Object.entries(circuit.elements)) {
    if (!(el.kind in registry)) {
      issues.push({
        severity: "error",
        code: "UNKNOWN_KIND",
        element: id,
        kind: el.kind,
        message: `Unknown hardware kind "${el.kind}" on element ${id}`,
      });
    }
  }

  for (const [cableId, cable] of Object.entries(circuit.cables)) {
    validateCable(cableId, cable, circuit, registry, issues);
  }

  // CAN ID conflicts: group elements by kind + canId, flag any set with
  // two or more entries. Scoped per-kind because different device
  // classes have independent CAN ID spaces on the same bus.
  const canBuckets = new Map<string, Uuid[]>();
  for (const [id, el] of Object.entries(circuit.elements)) {
    const def = registry[el.kind];
    if (!def?.configFields) continue;
    const hasCanField = def.configFields.some((f) => f.id === "canId");
    if (!hasCanField) continue;
    const canId = el.config.canId;
    if (canId === undefined || canId === "") continue;
    const key = `${el.kind}:${canId}`;
    const list = canBuckets.get(key);
    if (list) list.push(id);
    else canBuckets.set(key, [id]);
  }
  for (const [key, elementIds] of canBuckets) {
    if (elementIds.length < 2) continue;
    const [kind, canId] = key.split(":") as [HardwareKind, string];
    issues.push({
      severity: "warning",
      code: "CAN_ID_CONFLICT",
      kind,
      canId,
      elements: elementIds,
      message: `${elementIds.length} ${kind} elements share CAN ID ${canId}`,
    });
  }

  for (const [elementId, el] of Object.entries(circuit.elements)) {
    for (const [pin, cableIds] of Object.entries(el.connections)) {
      for (const cableId of cableIds) {
        const cable = circuit.cables[cableId];
        if (!cable) {
          issues.push({
            severity: "error",
            code: "ORPHANED_CONNECTION",
            element: elementId,
            pin,
            cable: cableId,
            message: `Element ${elementId} pin "${pin}" references missing cable ${cableId}`,
          });
          continue;
        }
        const left = cable.left.element === elementId && cable.left.pin === pin;
        const right =
          cable.right.element === elementId && cable.right.pin === pin;
        if (!left && !right) {
          issues.push({
            severity: "error",
            code: "ORPHANED_CONNECTION",
            element: elementId,
            pin,
            cable: cableId,
            message: `Element ${elementId} pin "${pin}" lists cable ${cableId}, but the cable doesn't reference this pin`,
          });
        }
      }
    }
  }

  return issues;
}

function validateCable(
  cableId: Uuid,
  cable: Cable,
  circuit: Circuit,
  registry: DeviceRegistry,
  issues: Issue[],
): void {
  const ends = [
    { side: "left" as const, ref: cable.left },
    { side: "right" as const, ref: cable.right },
  ];

  if (
    cable.left.element === cable.right.element &&
    cable.left.pin === cable.right.pin
  ) {
    issues.push({
      severity: "error",
      code: "SELF_CONNECTION",
      cable: cableId,
      message: `Cable ${cableId} connects a pin to itself`,
    });
  }

  if (
    cable.left.element > cable.right.element ||
    (cable.left.element === cable.right.element &&
      cable.left.pin > cable.right.pin)
  ) {
    issues.push({
      severity: "error",
      code: "NON_CANONICAL_ORDER",
      cable: cableId,
      message: `Cable ${cableId} endpoints are not in canonical order (left should sort <= right)`,
    });
  }

  if (cable.waypoints.length < 2) {
    issues.push({
      severity: "error",
      code: "SHORT_WAYPOINTS",
      cable: cableId,
      length: cable.waypoints.length,
      message: `Cable ${cableId} has ${cable.waypoints.length} waypoint(s); need at least 2`,
    });
  } else {
    for (let i = 0; i < cable.waypoints.length - 1; i++) {
      const a = cable.waypoints[i]!;
      const b = cable.waypoints[i + 1]!;
      if (a.x !== b.x && a.y !== b.y) {
        issues.push({
          severity: "error",
          code: "NON_ORTHOGONAL_SEGMENT",
          cable: cableId,
          segmentIndex: i,
          message: `Cable ${cableId} segment ${i} is not orthogonal: (${a.x}, ${a.y}) -> (${b.x}, ${b.y})`,
        });
      }
    }
  }

  const endpointPinKinds: Partial<Record<"left" | "right", PinKind>> = {};

  for (const { side, ref } of ends) {
    const el = circuit.elements[ref.element];
    if (!el) {
      issues.push({
        severity: "error",
        code: "DANGLING_ELEMENT",
        cable: cableId,
        endpoint: side,
        message: `Cable ${cableId}'s ${side} endpoint references missing element ${ref.element}`,
      });
      continue;
    }

    const def = registry[el.kind];
    if (!def) continue; // already flagged as UNKNOWN_KIND

    const pin = def.pins.find((p) => p.id === ref.pin);
    if (!pin) {
      issues.push({
        severity: "error",
        code: "UNKNOWN_PIN",
        cable: cableId,
        endpoint: side,
        pin: ref.pin,
        message: `Cable ${cableId}'s ${side} endpoint references unknown pin "${ref.pin}" on ${el.kind}`,
      });
      continue;
    }

    endpointPinKinds[side] = pin.kind;

    const connList = el.connections[ref.pin] ?? [];
    if (!connList.includes(cableId)) {
      issues.push({
        severity: "error",
        code: "ASYMMETRIC_CONNECTION",
        cable: cableId,
        endpoint: side,
        message: `Cable ${cableId}'s ${side} endpoint (${ref.element}.${ref.pin}) isn't listed in the element's connections`,
      });
    }

    if (cable.waypoints.length >= 2) {
      const expected: WorldPosition = {
        x: el.position.x + pin.position.x,
        y: el.position.y + pin.position.y,
      };
      const actual =
        side === "left"
          ? cable.waypoints[0]!
          : cable.waypoints[cable.waypoints.length - 1]!;
      if (
        Math.abs(actual.x - expected.x) > ENDPOINT_EPSILON ||
        Math.abs(actual.y - expected.y) > ENDPOINT_EPSILON
      ) {
        issues.push({
          severity: "warning",
          code: "ENDPOINT_OFFSET",
          cable: cableId,
          endpoint: side,
          expected,
          actual,
          message: `Cable ${cableId} ${side} endpoint is offset from pin ${el.kind}.${ref.pin} by (${(
            actual.x - expected.x
          ).toFixed(1)}, ${(actual.y - expected.y).toFixed(1)})`,
        });
      }
    }
  }

  if (
    endpointPinKinds.left &&
    endpointPinKinds.right &&
    endpointPinKinds.left !== endpointPinKinds.right
  ) {
    issues.push({
      severity: "warning",
      code: "PIN_KIND_MISMATCH",
      cable: cableId,
      leftKind: endpointPinKinds.left,
      rightKind: endpointPinKinds.right,
      message: `Cable ${cableId} connects a ${endpointPinKinds.left} pin to a ${endpointPinKinds.right} pin`,
    });
  }
}
