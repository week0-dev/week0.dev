import type {
  Cable,
  Circuit,
  ConfigFieldSpec,
  DeviceConfiguration,
  DeviceRegistry,
  HardwareElement,
  HardwareKind,
  PinId,
  PinSide,
  Uuid,
  WorldPosition,
} from "./types.js";
import { newUuid } from "./uuid.js";

/**
 * All helpers are pure: `(circuit, ...args) => newCircuit`. No throws
 * on invalid input — the resulting circuit may fail `validateCircuit`
 * (that's the contract: mutate first, validate second). Direct writes
 * to the circuit outside these helpers are discouraged; use these so
 * element.connections and cable endpoints stay in sync.
 */

export function createCircuit(): Circuit {
  return { version: 1, elements: {}, cables: {} };
}

export interface PlaceElementResult {
  circuit: Circuit;
  id: Uuid;
}

export function placeElement(
  circuit: Circuit,
  kind: HardwareKind,
  position: WorldPosition,
  idGen: () => Uuid = newUuid,
): PlaceElementResult {
  const id = idGen();
  const element: HardwareElement = {
    kind,
    position: { x: position.x, y: position.y },
    config: {},
    connections: {},
  };
  return {
    circuit: {
      ...circuit,
      elements: { ...circuit.elements, [id]: element },
    },
    id,
  };
}

/**
 * `placeElement` + fill the new element's `config` with defaults from
 * the kind's `DeviceConfiguration.configFields`. Fields with
 * `defaultAllocator: "next-can-id"` get the lowest positive integer
 * not already used by another element of the same kind.
 */
export function placeElementWithDefaults(
  circuit: Circuit,
  registry: DeviceRegistry,
  kind: HardwareKind,
  position: WorldPosition,
  idGen: () => Uuid = newUuid,
): PlaceElementResult {
  const { circuit: afterPlace, id } = placeElement(
    circuit,
    kind,
    position,
    idGen,
  );
  const def = registry[kind];
  if (!def?.configFields || def.configFields.length === 0) {
    return { circuit: afterPlace, id };
  }
  const config: Record<string, string> = {};
  for (const field of def.configFields) {
    const value = defaultFor(field, afterPlace, kind);
    if (value !== undefined) config[field.id] = value;
  }
  if (Object.keys(config).length === 0) return { circuit: afterPlace, id };
  const el = afterPlace.elements[id]!;
  return {
    circuit: {
      ...afterPlace,
      elements: { ...afterPlace.elements, [id]: { ...el, config } },
    },
    id,
  };
}

function defaultFor(
  field: ConfigFieldSpec,
  circuit: Circuit,
  kind: HardwareKind,
): string | undefined {
  if (field.defaultAllocator === "next-can-id") {
    return String(nextAvailableCanId(circuit, kind, field.id));
  }
  return field.default;
}

/**
 * Lowest positive integer not already used by any element of `kind`
 * on `circuit`. Scans `element.config[fieldId]` (default `"canId"`).
 * Starts from 1 — CAN ID 0 is often reserved as broadcast in FRC.
 */
export function nextAvailableCanId(
  circuit: Circuit,
  kind: HardwareKind,
  fieldId: string = "canId",
): number {
  const used = new Set<number>();
  for (const el of Object.values(circuit.elements)) {
    if (el.kind !== kind) continue;
    const raw = el.config[fieldId];
    if (raw === undefined) continue;
    const n = Number(raw);
    if (Number.isFinite(n) && Number.isInteger(n) && n >= 0) used.add(n);
  }
  let candidate = 1;
  while (used.has(candidate)) candidate++;
  return candidate;
}

/**
 * Move an element to a new world position. Every cable attached to the
 * element is updated so its endpoint waypoint follows the pin:
 *
 * - **Both endpoints on the moved element** (self-cable): translate all
 *   waypoints by the delta so the whole wire moves with the device.
 * - **One endpoint on the moved element, cable has >=3 waypoints**:
 *   shift the endpoint waypoint plus the adjacent intermediate waypoint
 *   on the aligned axis, preserving orthogonality of the first segment.
 * - **One endpoint, cable has exactly 2 waypoints**: shift the endpoint.
 *   If the new segment is no longer orthogonal, insert one elbow at
 *   `(newEndpoint.x, otherEndpoint.y)` so the wire becomes a clean L
 *   rather than a diagonal.
 *
 * The result still passes `validateCircuit` for the moved element's
 * cables as long as the input was valid.
 */
export function moveElement(
  circuit: Circuit,
  id: Uuid,
  to: WorldPosition,
): Circuit {
  const el = circuit.elements[id];
  if (!el) return circuit;
  const dx = to.x - el.position.x;
  const dy = to.y - el.position.y;
  if (dx === 0 && dy === 0) return circuit;

  const nextElements: Record<Uuid, HardwareElement> = {
    ...circuit.elements,
    [id]: { ...el, position: { x: to.x, y: to.y } },
  };

  const nextCables: Record<Uuid, Cable> = { ...circuit.cables };
  for (const [cableId, cable] of Object.entries(circuit.cables)) {
    const leftOn = cable.left.element === id;
    const rightOn = cable.right.element === id;
    if (!leftOn && !rightOn) continue;

    let waypoints = cable.waypoints;
    if (leftOn && rightOn) {
      waypoints = waypoints.map((w) => ({ x: w.x + dx, y: w.y + dy }));
    } else if (leftOn) {
      waypoints = shiftCableEndpoint(waypoints, "left", dx, dy);
    } else {
      waypoints = shiftCableEndpoint(waypoints, "right", dx, dy);
    }
    nextCables[cableId] = { ...cable, waypoints };
  }

  return { ...circuit, elements: nextElements, cables: nextCables };
}

/**
 * Translate a cable endpoint by (dx, dy) and repair orthogonality of
 * the adjacent segment when possible. Pure — returns a new array.
 */
export function shiftCableEndpoint(
  waypoints: WorldPosition[],
  end: "left" | "right",
  dx: number,
  dy: number,
): WorldPosition[] {
  if (waypoints.length === 0) return [];
  if (dx === 0 && dy === 0) {
    return waypoints.map((w) => ({ x: w.x, y: w.y }));
  }
  const next = waypoints.map((w) => ({ x: w.x, y: w.y }));
  const endIdx = end === "left" ? 0 : next.length - 1;
  const adjIdx = end === "left" ? 1 : next.length - 2;
  const originalEnd = waypoints[endIdx]!;
  next[endIdx] = { x: originalEnd.x + dx, y: originalEnd.y + dy };

  if (waypoints.length < 2) return next;

  if (waypoints.length >= 3) {
    // Intermediate waypoint adjacent — shift on the perpendicular axis
    // so the first segment stays orthogonal.
    const originalAdj = waypoints[adjIdx]!;
    if (originalEnd.y === originalAdj.y) {
      next[adjIdx] = { x: originalAdj.x, y: originalAdj.y + dy };
    } else if (originalEnd.x === originalAdj.x) {
      next[adjIdx] = { x: originalAdj.x + dx, y: originalAdj.y };
    }
    // else: original segment was diagonal already — don't repair.
    return next;
  }

  // 2-waypoint cable: the adjacent waypoint is the other endpoint, which
  // we must not move. Insert one elbow so the wire stays orthogonal.
  const newEnd = next[endIdx]!;
  const other = next[end === "left" ? 1 : 0]!;
  const stillOrthogonal = newEnd.x === other.x || newEnd.y === other.y;
  if (stillOrthogonal) return next;

  const elbow = { x: newEnd.x, y: other.y };
  if (end === "left") {
    next.splice(1, 0, elbow);
  } else {
    next.splice(next.length - 1, 0, elbow);
  }
  return next;
}

export function removeElement(circuit: Circuit, id: Uuid): Circuit {
  if (!circuit.elements[id]) return circuit;
  const touching = Object.entries(circuit.cables)
    .filter(([, c]) => c.left.element === id || c.right.element === id)
    .map(([cableId]) => cableId);
  let result = circuit;
  for (const cableId of touching) {
    result = removeCable(result, cableId);
  }
  const nextElements = { ...result.elements };
  delete nextElements[id];
  return { ...result, elements: nextElements };
}

export interface ConnectCableResult {
  circuit: Circuit;
  id: Uuid;
}

/**
 * Wire two pins together. Endpoints are re-ordered to canonical form
 * (`left.element <= right.element` lex, tie-break by pin id); if the
 * swap happens, `waypoints` is reversed too.
 *
 * Doesn't guard against self-connections, bad kinds, non-orthogonal
 * segments, or mismatched endpoint anchors — `validateCircuit` catches
 * those. Does canonicalize waypoints (drop zero-length + collinear
 * segments).
 */
export function connectCable(
  circuit: Circuit,
  left: PinId,
  right: PinId,
  waypoints: WorldPosition[],
  idGen: () => Uuid = newUuid,
): ConnectCableResult {
  const id = idGen();
  const { left: l, right: r, swapped } = canonicalEndpoints(left, right);
  const ordered = swapped ? [...waypoints].reverse() : [...waypoints];
  const cable: Cable = {
    left: { element: l.element, pin: l.pin },
    right: { element: r.element, pin: r.pin },
    waypoints: canonicalizeWaypoints(ordered),
  };

  let elements = circuit.elements;
  elements = withCableAttached(elements, id, cable.left);
  elements = withCableAttached(elements, id, cable.right);

  return {
    circuit: {
      ...circuit,
      elements,
      cables: { ...circuit.cables, [id]: cable },
    },
    id,
  };
}

/**
 * True if any cable in `circuit` already connects `a` and `b` (in either
 * direction). Used by the editor to reject a second click-wire between
 * the same pair of pins.
 */
export function cableBetween(
  circuit: Circuit,
  a: PinId,
  b: PinId,
): Uuid | undefined {
  const el = circuit.elements[a.element];
  if (!el) return undefined;
  const incident = el.connections[a.pin] ?? [];
  for (const cableId of incident) {
    const c = circuit.cables[cableId];
    if (!c) continue;
    const otherEnd =
      c.left.element === a.element && c.left.pin === a.pin ? c.right : c.left;
    if (otherEnd.element === b.element && otherEnd.pin === b.pin) {
      return cableId;
    }
  }
  return undefined;
}

export function removeCable(circuit: Circuit, cableId: Uuid): Circuit {
  const cable = circuit.cables[cableId];
  if (!cable) return circuit;
  let elements = circuit.elements;
  elements = withCableDetached(elements, cableId, cable.left);
  elements = withCableDetached(elements, cableId, cable.right);
  const nextCables = { ...circuit.cables };
  delete nextCables[cableId];
  return { ...circuit, elements, cables: nextCables };
}

// ---- Geometry helpers -----------------------------------------------------

/**
 * Collapse zero-length and collinear segments. Preserves endpoints.
 * Non-orthogonal input is *not* repaired — `validateCircuit` surfaces it.
 */
export function canonicalizeWaypoints(
  waypoints: WorldPosition[],
): WorldPosition[] {
  if (waypoints.length < 2) {
    return waypoints.map((w) => ({ x: w.x, y: w.y }));
  }
  const out: WorldPosition[] = [{ x: waypoints[0]!.x, y: waypoints[0]!.y }];
  for (let i = 1; i < waypoints.length; i++) {
    const cur = waypoints[i]!;
    const last = out[out.length - 1]!;
    if (last.x === cur.x && last.y === cur.y) continue;
    if (out.length >= 2) {
      const prev = out[out.length - 2]!;
      const sameX = prev.x === last.x && last.x === cur.x;
      const sameY = prev.y === last.y && last.y === cur.y;
      if (sameX || sameY) {
        out[out.length - 1] = { x: cur.x, y: cur.y };
        continue;
      }
    }
    out.push({ x: cur.x, y: cur.y });
  }
  return out;
}

export interface CanonicalEndpoints {
  left: PinId;
  right: PinId;
  swapped: boolean;
}

export function canonicalEndpoints(a: PinId, b: PinId): CanonicalEndpoints {
  if (a.element < b.element) return { left: a, right: b, swapped: false };
  if (a.element > b.element) return { left: b, right: a, swapped: true };
  if (a.pin <= b.pin) return { left: a, right: b, swapped: false };
  return { left: b, right: a, swapped: true };
}

/** World position of a pin on an instance — element center + pin offset. */
export function pinWorldPosition(
  circuit: Circuit,
  registry: DeviceRegistry,
  ref: PinId,
): WorldPosition | undefined {
  const el = circuit.elements[ref.element];
  if (!el) return undefined;
  const def = registry[el.kind];
  if (!def) return undefined;
  const pin = def.pins.find((p) => p.id === ref.pin);
  if (!pin) return undefined;
  const local = effectivePinLocal(pin.position, pin.side, el.flipH, el.flipV);
  return {
    x: el.position.x + local.x,
    y: el.position.y + local.y,
  };
}

/**
 * Pin local position after applying the element's flip flags. The
 * flip is semantic, not a true mirror: `flipV` only moves pins that
 * sit on the top/bottom edge (swaps them across the device's middle
 * row), and `flipH` only moves pins on the left/right edge. Pins on
 * an orthogonal edge stay put. This lets the user rotate a device's
 * top-row of pins to the bottom without also inverting the vertical
 * ordering of its left/right pins.
 */
export function effectivePinLocal(
  position: WorldPosition,
  side: PinSide | undefined,
  flipH?: boolean,
  flipV?: boolean,
): WorldPosition {
  const horizontalEdge = side === "left" || side === "right";
  const verticalEdge = side === "top" || side === "bottom";
  return {
    x: flipH && horizontalEdge ? -position.x : position.x,
    y: flipV && verticalEdge ? -position.y : position.y,
  };
}

/** Pin side after applying the element's flip flags. */
export function effectivePinSide<T extends string | undefined>(
  side: T,
  flipH?: boolean,
  flipV?: boolean,
): T {
  if (flipH) {
    if (side === "left") return "right" as T;
    if (side === "right") return "left" as T;
  }
  if (flipV) {
    if (side === "top") return "bottom" as T;
    if (side === "bottom") return "top" as T;
  }
  return side;
}

// ---- Internal -------------------------------------------------------------

function withCableAttached(
  elements: Record<Uuid, HardwareElement>,
  cableId: Uuid,
  pin: PinId,
): Record<Uuid, HardwareElement> {
  const el = elements[pin.element];
  if (!el) return elements;
  const list = el.connections[pin.pin] ?? [];
  return {
    ...elements,
    [pin.element]: {
      ...el,
      connections: { ...el.connections, [pin.pin]: [...list, cableId] },
    },
  };
}

function withCableDetached(
  elements: Record<Uuid, HardwareElement>,
  cableId: Uuid,
  pin: PinId,
): Record<Uuid, HardwareElement> {
  const el = elements[pin.element];
  if (!el) return elements;
  const list = el.connections[pin.pin];
  if (!list) return elements;
  const idx = list.indexOf(cableId);
  if (idx === -1) return elements;
  const next = [...list.slice(0, idx), ...list.slice(idx + 1)];
  let nextConnections: Record<string, Uuid[]>;
  if (next.length === 0) {
    nextConnections = { ...el.connections };
    delete nextConnections[pin.pin];
  } else {
    nextConnections = { ...el.connections, [pin.pin]: next };
  }
  return {
    ...elements,
    [pin.element]: { ...el, connections: nextConnections },
  };
}

/**
 * Mass per `HardwareKind` for `autoLayoutCircuit`. "Backbone" devices
 * (power source, distribution, main controller) move more slowly
 * than "limb" devices (motor controllers, motors), so the layout
 * settles around the backbone instead of around whichever element
 * happened to get scheduled first.
 */
const LAYOUT_MASS: Record<HardwareKind, number> = {
  battery: 2.0,
  pdh: 2.0,
  "systemcore-simple": 2.0,
  "pwm-motor-controller": 1.0,
  "dc-motor": 1.0,
};

/**
 * Preferred same-kind similarity axis. `"x"` = elements of this kind
 * want to share an x-coordinate (vertical column); `"y"` = share a
 * y-coordinate (horizontal row); `"auto"` = pick whichever axis
 * they're already closer on (bistable — the previous default). MCs
 * stack as a column; DC motors also as a column (which naturally
 * ends up beside the MC column via each pair's cable spring, giving
 * a grid layout where each MC sits horizontally aligned with its
 * motor).
 */
type SimilarityAxis = "x" | "y" | "auto";
const LAYOUT_SIMILARITY_AXIS: Record<HardwareKind, SimilarityAxis> = {
  battery: "auto",
  pdh: "auto",
  "systemcore-simple": "auto",
  "pwm-motor-controller": "x",
  "dc-motor": "x",
};

/**
 * Per-kind multiplier on `LAYOUT_SIMILARITY_K`. MCs and DC motors get
 * a huge boost so their column alignment is effectively mandatory —
 * repeated units always share the same x — while other kinds keep
 * the baseline soft pull.
 */
const LAYOUT_SIMILARITY_STRENGTH: Record<HardwareKind, number> = {
  battery: 1,
  pdh: 1,
  "systemcore-simple": 1,
  "pwm-motor-controller": 30,
  "dc-motor": 30,
};

/**
 * Tunable parameters for `autoLayoutCircuit`. The per-kind maps
 * (`LAYOUT_MASS`, `LAYOUT_SIMILARITY_AXIS`, `LAYOUT_SIMILARITY_STRENGTH`)
 * are intentionally kept as module-level constants — they encode
 * domain semantics (PDH is heavy, MCs want to be in a column) and
 * aren't the kind of thing to tweak per circuit.
 */
export interface AutoLayoutParams {
  /** Simulation iterations. More = more convergence, slower. */
  iterations: number;
  /** Base cable-spring gain. Rest length is 0. */
  springK: number;
  /**
   * Maximum boost on the spring strength from pair exclusivity
   * (`(cablesAB / totalA) * (cablesAB / totalB)`). Effective spring K
   * is `springK * (1 + pairSpringBoost * exclusivity)`. Exclusive
   * MC↔motor pairs collapse tight; hub-like PDH connections don't.
   */
  pairSpringBoost: number;
  /** Coulomb repulsion between every element pair. */
  repelK: number;
  /** Same-kind alignment pull (times per-kind strength multiplier). */
  similarityK: number;
  /** Soft pull toward origin, catches runaway weakly-connected elements. */
  gravityK: number;
  /** Per-iteration displacement clamp. Smaller = more stable, slower. */
  maxStep: number;
  /** Cooling multiplier on `maxStep` each iteration. */
  cool: number;
}

export const DEFAULT_AUTO_LAYOUT_PARAMS: AutoLayoutParams = {
  iterations: 200,
  springK: 0.012,
  pairSpringBoost: 60,
  repelK: 500_000,
  similarityK: 0.25,
  gravityK: 0.001,
  maxStep: 40,
  cool: 0.985,
};

const LAYOUT_MIN_GAP = 10;
const LAYOUT_SEED_RADIUS = 220;
const LAYOUT_SNAP_GRID = 10;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * Force-directed auto-layout. Cables pull connected elements together
 * (springs, rest length 0, scaled by cable count), every pair of
 * elements repels each other (Coulomb on edge-to-edge gap so large
 * bodies claim more space), and same-kind elements attract each other
 * gently (so repeated MC/motor rows read as a unit). Heavy kinds
 * (battery / PDH / systemcore) have mass 2 so they anchor the
 * layout. After positions settle, each element greedily picks the
 * flip combo that minimizes its Manhattan wire length.
 *
 * Cable waypoints are reseeded as trivial L-shapes; the caller is
 * expected to run libavoid afterward for the real geometry.
 */
export function autoLayoutCircuit(
  circuit: Circuit,
  registry: DeviceRegistry,
  params?: Partial<AutoLayoutParams>,
): Circuit {
  const p: AutoLayoutParams = { ...DEFAULT_AUTO_LAYOUT_PARAMS, ...params };
  type Node = {
    id: Uuid;
    element: HardwareElement;
    def: DeviceConfiguration;
    mass: number;
    halfDiag: number;
    pos: WorldPosition;
    flipH: boolean;
    flipV: boolean;
  };

  const nodes: Node[] = [];
  for (const [id, element] of Object.entries(circuit.elements)) {
    const def = registry[element.kind];
    if (!def) continue;
    const halfDiag = Math.hypot(def.size.width, def.size.height) / 2;
    nodes.push({
      id,
      element,
      def,
      mass: LAYOUT_MASS[element.kind] ?? 1,
      halfDiag,
      pos: { x: element.position.x, y: element.position.y },
      flipH: !!element.flipH,
      flipV: !!element.flipV,
    });
  }
  const nodeById = new Map(nodes.map((n) => [n.id, n] as const));

  // If multiple elements coincide (first-ever Auto-Arrange on a
  // freshly-placed circuit), nudge them onto a golden-angle spiral so
  // repulsion has a direction to push along.
  seedPositions(nodes);

  const edges = Object.values(circuit.cables)
    .map((c) => {
      const a = nodeById.get(c.left.element);
      const b = nodeById.get(c.right.element);
      if (!a || !b || a === b) return null;
      const aPin = a.def.pins.find((p) => p.id === c.left.pin);
      const bPin = b.def.pins.find((p) => p.id === c.right.pin);
      if (!aPin || !bPin) return null;
      return {
        a,
        b,
        aPinLocal: aPin.position,
        aPinSide: aPin.side,
        bPinLocal: bPin.position,
        bPinSide: bPin.side,
        exclusivity: 0,
      };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);

  // Compute exclusivity per edge:
  //   fracA = cables(a,b) / totalCables(a)
  //   fracB = cables(a,b) / totalCables(b)
  //   exclusivity = fracA * fracB
  //
  // Tight dedicated pairs (DC motor with both cables to its MC) yield
  // high exclusivity; hub-to-leaf cables (one of PDH's 24 outputs to
  // one of many MCs) yield low exclusivity.
  const pairKey = (a: Uuid, b: Uuid) =>
    a < b ? `${a}|${b}` : `${b}|${a}`;
  const edgeCountByPair = new Map<string, number>();
  const totalCablesByNode = new Map<Uuid, number>();
  for (const edge of edges) {
    const key = pairKey(edge.a.id, edge.b.id);
    edgeCountByPair.set(key, (edgeCountByPair.get(key) ?? 0) + 1);
    totalCablesByNode.set(
      edge.a.id,
      (totalCablesByNode.get(edge.a.id) ?? 0) + 1,
    );
    totalCablesByNode.set(
      edge.b.id,
      (totalCablesByNode.get(edge.b.id) ?? 0) + 1,
    );
  }
  for (const edge of edges) {
    const key = pairKey(edge.a.id, edge.b.id);
    const shared = edgeCountByPair.get(key) ?? 1;
    const totalA = totalCablesByNode.get(edge.a.id) ?? 1;
    const totalB = totalCablesByNode.get(edge.b.id) ?? 1;
    edge.exclusivity = (shared / totalA) * (shared / totalB);
  }

  let step = p.maxStep;
  for (let iter = 0; iter < p.iterations; iter++) {
    const forces = new Map<Uuid, WorldPosition>();
    for (const node of nodes) forces.set(node.id, { x: 0, y: 0 });

    // Cable springs — rest length 0, pull toward partner pin.
    for (const edge of edges) {
      const aLocal = effectivePinLocal(
        edge.aPinLocal,
        edge.aPinSide,
        edge.a.flipH,
        edge.a.flipV,
      );
      const bLocal = effectivePinLocal(
        edge.bPinLocal,
        edge.bPinSide,
        edge.b.flipH,
        edge.b.flipV,
      );
      const aPinWorld = { x: edge.a.pos.x + aLocal.x, y: edge.a.pos.y + aLocal.y };
      const bPinWorld = { x: edge.b.pos.x + bLocal.x, y: edge.b.pos.y + bLocal.y };
      const dx = bPinWorld.x - aPinWorld.x;
      const dy = bPinWorld.y - aPinWorld.y;
      const dist = Math.max(Math.hypot(dx, dy), 1);
      const k = p.springK * (1 + p.pairSpringBoost * edge.exclusivity);
      const mag = k * dist;
      const fx = (dx / dist) * mag;
      const fy = (dy / dist) * mag;
      addForce(forces, edge.a.id, fx, fy);
      addForce(forces, edge.b.id, -fx, -fy);
    }

    // Pairwise terms — repulsion for all, similarity for same kind.
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]!;
        const b = nodes[j]!;
        const dx = a.pos.x - b.pos.x;
        const dy = a.pos.y - b.pos.y;
        const centerDist = Math.max(Math.hypot(dx, dy), 1);
        const edgeGap = Math.max(
          centerDist - a.halfDiag - b.halfDiag,
          LAYOUT_MIN_GAP,
        );
        const repel = p.repelK / (edgeGap * edgeGap);
        const ux = dx / centerDist;
        const uy = dy / centerDist;
        addForce(forces, a.id, ux * repel, uy * repel);
        addForce(forces, b.id, -ux * repel, -uy * repel);

        if (a.element.kind === b.element.kind) {
          // Alignment-style similarity: pull a and b along a single
          // axis so same-kind elements share a column or row. The
          // axis is per-kind: MCs stack vertically (shared x), DC
          // motors likewise form a column (ends up beside the MC
          // column because each pair's cable spring pulls them toward
          // the same y). Devices tagged "auto" pick the axis they're
          // already closer on — bistable, like the original behavior.
          const prefer = LAYOUT_SIMILARITY_AXIS[a.element.kind];
          const axis: "x" | "y" =
            prefer === "x"
              ? "x"
              : prefer === "y"
                ? "y"
                : Math.abs(dx) < Math.abs(dy)
                  ? "x"
                  : "y";
          const k =
            p.similarityK *
            (LAYOUT_SIMILARITY_STRENGTH[a.element.kind] ?? 1);
          if (axis === "x") {
            const push = k * dx;
            addForce(forces, a.id, -push, 0);
            addForce(forces, b.id, push, 0);
          } else {
            const push = k * dy;
            addForce(forces, a.id, 0, -push);
            addForce(forces, b.id, 0, push);
          }
        }
      }
    }

    // Gravity: soft pull toward origin, applied last so it's just a
    // bounding floor on runaway motion — doesn't fight springs or
    // repulsion in the normal case.
    for (const node of nodes) {
      const f = forces.get(node.id)!;
      f.x -= node.pos.x * p.gravityK;
      f.y -= node.pos.y * p.gravityK;
    }

    // Integrate.
    for (const node of nodes) {
      const f = forces.get(node.id)!;
      const fmag = Math.hypot(f.x, f.y);
      const clamp = fmag > step ? step / fmag : 1;
      const scale = clamp / node.mass;
      node.pos.x += f.x * scale;
      node.pos.y += f.y * scale;
    }
    step *= p.cool;
  }

  // Flip pass — greedy, 2 passes so a neighbor's flip can unlock a
  // better local choice.
  const FLIP_OPTIONS: ReadonlyArray<[boolean, boolean]> = [
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ];
  for (let pass = 0; pass < 2; pass++) {
    for (const node of nodes) {
      // Respect the device's own `flippable` opt-out (e.g. PDH's
      // 24-channel output layout is conventional, flipping would be
      // confusing).
      if (node.def.flippable === false) continue;
      let bestH = node.flipH;
      let bestV = node.flipV;
      let bestCost = Infinity;
      for (const [fh, fv] of FLIP_OPTIONS) {
        node.flipH = fh;
        node.flipV = fv;
        let cost = 0;
        for (const edge of edges) {
          if (edge.a !== node && edge.b !== node) continue;
          const aLocal = effectivePinLocal(
            edge.aPinLocal,
            edge.aPinSide,
            edge.a.flipH,
            edge.a.flipV,
          );
          const bLocal = effectivePinLocal(
            edge.bPinLocal,
            edge.bPinSide,
            edge.b.flipH,
            edge.b.flipV,
          );
          const aw = {
            x: edge.a.pos.x + aLocal.x,
            y: edge.a.pos.y + aLocal.y,
          };
          const bw = {
            x: edge.b.pos.x + bLocal.x,
            y: edge.b.pos.y + bLocal.y,
          };
          cost += Math.abs(aw.x - bw.x) + Math.abs(aw.y - bw.y);
        }
        // Prefer unflipped on ties — small epsilon bias.
        const bias = (fh ? 0.0001 : 0) + (fv ? 0.0001 : 0);
        if (cost + bias < bestCost) {
          bestCost = cost + bias;
          bestH = fh;
          bestV = fv;
        }
      }
      node.flipH = bestH;
      node.flipV = bestV;
    }
  }

  // Recenter: the force-directed swarm has no absolute anchor, so it
  // drifts wherever the integrator took it. Shift every node so the
  // centroid lands on the world origin. Done before snapping so the
  // final positions line up on the 10-unit grid.
  if (nodes.length > 0) {
    let cx = 0;
    let cy = 0;
    for (const node of nodes) {
      cx += node.pos.x;
      cy += node.pos.y;
    }
    cx /= nodes.length;
    cy /= nodes.length;
    for (const node of nodes) {
      node.pos.x -= cx;
      node.pos.y -= cy;
    }
  }

  // Snap to grid.
  for (const node of nodes) {
    node.pos.x = Math.round(node.pos.x / LAYOUT_SNAP_GRID) * LAYOUT_SNAP_GRID;
    node.pos.y = Math.round(node.pos.y / LAYOUT_SNAP_GRID) * LAYOUT_SNAP_GRID;
  }

  // Build output circuit.
  const nextElements: Record<Uuid, HardwareElement> = {};
  for (const [id, element] of Object.entries(circuit.elements)) {
    const node = nodeById.get(id);
    if (!node) {
      nextElements[id] = element;
      continue;
    }
    const next: HardwareElement = {
      kind: element.kind,
      position: { x: node.pos.x, y: node.pos.y },
      config: element.config,
      connections: element.connections,
      ...(node.flipH ? { flipH: true } : {}),
      ...(node.flipV ? { flipV: true } : {}),
    };
    nextElements[id] = next;
  }

  const withNewPositions: Circuit = {
    ...circuit,
    elements: nextElements,
    cables: circuit.cables,
  };

  const nextCables: Record<Uuid, Cable> = {};
  for (const [cableId, cable] of Object.entries(circuit.cables)) {
    const from = pinWorldPosition(withNewPositions, registry, cable.left);
    const to = pinWorldPosition(withNewPositions, registry, cable.right);
    if (!from || !to) {
      nextCables[cableId] = cable;
      continue;
    }
    const seed =
      from.x === to.x || from.y === to.y
        ? [from, to]
        : [from, { x: to.x, y: from.y }, to];
    nextCables[cableId] = { ...cable, waypoints: canonicalizeWaypoints(seed) };
  }

  return { ...withNewPositions, cables: nextCables };
}

function addForce(
  forces: Map<Uuid, WorldPosition>,
  id: Uuid,
  dx: number,
  dy: number,
): void {
  const f = forces.get(id)!;
  f.x += dx;
  f.y += dy;
}

function seedPositions(
  nodes: Array<{ id: Uuid; pos: WorldPosition }>,
): void {
  // Group indices by exact position; any group with >1 member means
  // coincident elements that need splitting.
  const buckets = new Map<string, number[]>();
  nodes.forEach((n, i) => {
    const key = `${n.pos.x},${n.pos.y}`;
    const bucket = buckets.get(key) ?? [];
    bucket.push(i);
    buckets.set(key, bucket);
  });
  for (const bucket of buckets.values()) {
    if (bucket.length <= 1) continue;
    bucket.forEach((idx, k) => {
      const r = LAYOUT_SEED_RADIUS * Math.sqrt(k + 1);
      const theta = GOLDEN_ANGLE * k;
      nodes[idx]!.pos = {
        x: nodes[idx]!.pos.x + r * Math.cos(theta),
        y: nodes[idx]!.pos.y + r * Math.sin(theta),
      };
    });
  }
}

/**
 * Optimistically wire obvious same-class connections and semantic
 * bindings. Only touches pins that are completely unconnected on both
 * sides — never adds a second cable to a pin that's already in use.
 *
 * Rules applied, in order:
 *   1. battery.pos/neg → pdh.in+/-
 *   2. pdh.can-h-in/l-in ↔ systemcore.can-h-out/l-out
 *   3. Each PWM MC claims the next-free PDH output pair (outN+ / outN-)
 *      for its V+/V- rails
 *   4. Each PWM MC drives its *nearest* unclaimed DC motor (m+ → m+,
 *      m- → m-)
 *   5. Each PWM MC claims the next-free SystemCore smart-io port for
 *      its PWM signal
 *
 * Cable waypoints are seeded with trivial L-shapes; the caller is
 * expected to run libavoid afterward for the real geometry.
 */
export function autoWireCircuit(
  circuit: Circuit,
  registry: DeviceRegistry,
  idGen: () => Uuid = newUuid,
): Circuit {
  let current = circuit;

  const byKind = (kind: HardwareKind): Array<{ id: Uuid; element: HardwareElement }> => {
    const out: Array<{ id: Uuid; element: HardwareElement }> = [];
    for (const [id, element] of Object.entries(current.elements)) {
      if (element.kind === kind) out.push({ id, element });
    }
    // Deterministic order so a given circuit always wires the same way.
    out.sort((a, b) => a.id.localeCompare(b.id));
    return out;
  };

  const pinInUse = (pin: PinId): boolean => {
    const el = current.elements[pin.element];
    if (!el) return true;
    return (el.connections[pin.pin] ?? []).length > 0;
  };

  const wire = (a: PinId, b: PinId): void => {
    if (pinInUse(a) || pinInUse(b)) return;
    const from = pinWorldPosition(current, registry, a);
    const to = pinWorldPosition(current, registry, b);
    if (!from || !to) return;
    const seed =
      from.x === to.x || from.y === to.y
        ? [from, to]
        : [from, { x: to.x, y: from.y }, to];
    current = connectCable(current, a, b, seed, idGen).circuit;
  };

  // 1. Battery → PDH input. Works for single or multiple batteries /
  //    PDHs: every pair gets wired (pinInUse guards against duplicates
  //    when a battery or PDH is already hooked up).
  for (const bat of byKind("battery")) {
    for (const pdh of byKind("pdh")) {
      wire({ element: bat.id, pin: "pos" }, { element: pdh.id, pin: "in+" });
      wire({ element: bat.id, pin: "neg" }, { element: pdh.id, pin: "in-" });
    }
  }

  // 2. PDH ↔ SystemCore CAN daisy-chain (PDH.*-in ↔ SystemCore.*-out).
  for (const pdh of byKind("pdh")) {
    for (const sc of byKind("systemcore-simple")) {
      wire(
        { element: pdh.id, pin: "can-h-in" },
        { element: sc.id, pin: "can-h-out" },
      );
      wire(
        { element: pdh.id, pin: "can-l-in" },
        { element: sc.id, pin: "can-l-out" },
      );
    }
  }

  // 3. PDH outputs → power-consuming devices. SystemCore gets served
  //    before MCs (the main controller is the priority load). Each
  //    consumer claims one unused output pair; consumers spill onto
  //    additional PDHs if one runs out.
  const PDH_OUTPUT_COUNT = 24;
  const mcs = byKind("pwm-motor-controller");
  const powerConsumers: Array<{ id: Uuid }> = [
    ...byKind("systemcore-simple"),
    ...mcs,
  ];
  for (const pdh of byKind("pdh")) {
    for (let i = 0; i < PDH_OUTPUT_COUNT; i++) {
      const plus: PinId = { element: pdh.id, pin: `out${i}+` };
      const minus: PinId = { element: pdh.id, pin: `out${i}-` };
      if (pinInUse(plus) || pinInUse(minus)) continue;
      const consumer = powerConsumers.find(
        (c) => !pinInUse({ element: c.id, pin: "pwr+" }),
      );
      if (!consumer) break;
      wire(plus, { element: consumer.id, pin: "pwr+" });
      wire(minus, { element: consumer.id, pin: "pwr-" });
    }
  }

  // 4. MC → DC motor. Each MC claims its nearest unclaimed motor so
  //    repeated MC/motor pairs stay physically paired after
  //    autoLayoutCircuit arranges them.
  const availableMotors = new Set(byKind("dc-motor").map((e) => e.id));
  for (const mc of mcs) {
    const mcPos = current.elements[mc.id]!.position;
    if (pinInUse({ element: mc.id, pin: "m+" })) continue;
    let nearestId: Uuid | undefined;
    let nearestDist = Infinity;
    for (const motorId of availableMotors) {
      const motorPos = current.elements[motorId]!.position;
      const d = Math.hypot(motorPos.x - mcPos.x, motorPos.y - mcPos.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearestId = motorId;
      }
    }
    if (!nearestId) break;
    availableMotors.delete(nearestId);
    wire(
      { element: mc.id, pin: "m+" },
      { element: nearestId, pin: "m+" },
    );
    wire(
      { element: mc.id, pin: "m-" },
      { element: nearestId, pin: "m-" },
    );
  }

  // 5. SystemCore smart-io → MC PWM. Allocate ports 0..5 to MCs in order.
  const SMART_IO_COUNT = 6;
  for (const sc of byKind("systemcore-simple")) {
    for (let i = 0; i < SMART_IO_COUNT; i++) {
      const port: PinId = { element: sc.id, pin: `smart-io-${i}` };
      if (pinInUse(port)) continue;
      const mc = mcs.find((m) => !pinInUse({ element: m.id, pin: "pwm" }));
      if (!mc) break;
      wire(port, { element: mc.id, pin: "pwm" });
    }
  }

  return current;
}
