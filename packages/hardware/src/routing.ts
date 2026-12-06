import { AvoidLib } from "libavoid-js";
import type {
  Cable,
  Circuit,
  DeviceRegistry,
  PinConfiguration,
  PinId,
  PinSide,
  Uuid,
  WorldPosition,
} from "./types.js";
import {
  canonicalEndpoints,
  canonicalizeWaypoints,
  effectivePinSide,
  pinWorldPosition,
} from "./circuit.js";

/**
 * Orthogonal connector routing via libavoid-js (WASM). Pure async
 * surface — no DOM, no Solid. The caller (web app or Storybook) is
 * responsible for supplying the .wasm asset URL on first load.
 *
 * Routing strategy: every wire leaves its pin with a fixed-length
 * straight stub perpendicular to the device edge (`STUB_LENGTH`), then
 * libavoid routes the rest between the stub endpoints. The stub is
 * static — not computed by libavoid — so wires always visibly originate
 * from the pin edge before any obstacle avoidance kicks in.
 */

/**
 * Tunable parameters for `routeCircuit` / `routeNewCable`. User-facing
 * via the hardware editor's dev panel.
 */
export interface RoutingParams {
  /**
   * Minimum distance libavoid keeps wires from any device body.
   * Should stay larger than `idealNudgingDistance` or libavoid may
   * produce diagonal joins in corridors too narrow for nudged runs.
   */
  shapeBufferDistance: number;
  /**
   * Minimum separation between parallel wires. One global value —
   * libavoid doesn't expose per-connector nudging; pair bundling is
   * approximated via the router's "shared path" options, not by
   * running a separate router.
   */
  idealNudgingDistance: number;
  /**
   * Mandatory perpendicular stub coming out of each pin ("jutout").
   * When `forceDirection` is `true` this can be smaller than
   * `shapeBufferDistance` — the direction constraint still forces
   * libavoid to escape the owning device's buffer along the stub
   * axis. When `forceDirection` is `false`, keep stub > buffer or
   * libavoid will cut through the device body.
   */
  stubLength: number;
  /**
   * "Auto-orient" — force libavoid to leave each stub endpoint in
   * the direction perpendicular to the pin's device edge. `true`
   * gives clean perpendicular exits (and lets stub be short); `false`
   * uses `ConnDirAll` so libavoid picks any orthogonal direction at
   * the stub endpoint, trading clean exits for shorter total wire
   * length on awkward layouts.
   */
  forceDirection: boolean;
}

export const DEFAULT_ROUTING_PARAMS: RoutingParams = {
  shapeBufferDistance: 30,
  idealNudgingDistance: 15,
  stubLength: 15,
  forceDirection: true,
};

let loadPromise: Promise<void> | null = null;

export async function loadAvoid(wasmUrl?: string): Promise<void> {
  if (!loadPromise) {
    loadPromise = AvoidLib.load(wasmUrl).catch((err) => {
      loadPromise = null;
      throw err;
    });
  }
  return loadPromise;
}

export function avoidReady(): boolean {
  return AvoidLib.avoidLib !== undefined;
}

/**
 * Re-route every cable in the circuit using libavoid's orthogonal
 * router with nudging. Devices become obstacles; existing cable
 * waypoints are discarded. Returns a new Circuit; `elements` and cable
 * endpoints are unchanged, only `cables[*].waypoints` is rewritten.
 *
 * Single global nudging distance — libavoid doesn't expose
 * per-connector tuning. Earlier revisions tried a two-router
 * pair/singleton split but the cross-router unawareness introduced
 * visual collisions that weren't worth the gain.
 */
export async function routeCircuit(
  circuit: Circuit,
  registry: DeviceRegistry,
  wasmUrl?: string,
  params?: Partial<RoutingParams>,
): Promise<Circuit> {
  if (!avoidReady()) await loadAvoid(wasmUrl);
  const Avoid = AvoidLib.getInstance();
  const rp: RoutingParams = { ...DEFAULT_ROUTING_PARAMS, ...params };

  const router = buildRouter(Avoid, rp);
  try {
    for (const el of Object.values(circuit.elements)) {
      const def = registry[el.kind];
      if (!def) continue;
      router.addShape({
        x: el.position.x - def.size.width / 2,
        y: el.position.y - def.size.height / 2,
        width: def.size.width,
        height: def.size.height,
      });
    }

    interface PendingCable {
      cableId: Uuid;
      pinA: WorldPosition;
      sideA: PinSide | undefined;
      pinB: WorldPosition;
      sideB: PinSide | undefined;
      conn: ReturnType<typeof router.addConnector>;
    }

    const pending: PendingCable[] = [];
    for (const [cableId, cable] of Object.entries(circuit.cables)) {
      const endA = resolveStub(circuit, registry, cable.left, rp.stubLength);
      const endB = resolveStub(circuit, registry, cable.right, rp.stubLength);
      if (!endA || !endB) continue;
      const conn = router.addConnector(
        {
          x: endA.stub.x,
          y: endA.stub.y,
          directions: sideToConnDir(Avoid, endA.side, rp.forceDirection),
        },
        {
          x: endB.stub.x,
          y: endB.stub.y,
          directions: sideToConnDir(Avoid, endB.side, rp.forceDirection),
        },
      );
      pending.push({
        cableId,
        pinA: endA.pin,
        sideA: endA.side,
        pinB: endB.pin,
        sideB: endB.side,
        conn,
      });
    }

    router.processTransaction();

    const nextCables: Record<Uuid, Cable> = { ...circuit.cables };
    for (const pc of pending) {
      const route = pc.conn.displayRoute();
      let waypoints: WorldPosition[] = [
        pc.pinA,
        ...route.map((pt) => ({ x: pt.x, y: pt.y })),
        pc.pinB,
      ];
      waypoints = snapStubOrthogonal(waypoints, "left", pc.sideA);
      waypoints = snapStubOrthogonal(waypoints, "right", pc.sideB);
      const cable = nextCables[pc.cableId];
      if (!cable) continue;
      nextCables[pc.cableId] = {
        ...cable,
        waypoints: canonicalizeWaypoints(waypoints),
      };
    }
    return { ...circuit, cables: nextCables };
  } finally {
    router.delete();
  }
}

function buildRouter(
  Avoid: ReturnType<typeof AvoidLib.getInstance>,
  rp: RoutingParams,
) {
  const router = new Avoid.Router(Avoid.RouterFlag.OrthogonalRouting);
  router.setRoutingParameter(
    Avoid.RoutingParameter.shapeBufferDistance,
    rp.shapeBufferDistance,
  );
  router.setRoutingParameter(
    Avoid.RoutingParameter.idealNudgingDistance,
    rp.idealNudgingDistance,
  );
  router.setRoutingOption(
    Avoid.RoutingOption.nudgeOrthogonalSegmentsConnectedToShapes,
    true,
  );
  router.setRoutingOption(
    Avoid.RoutingOption.nudgeOrthogonalTouchingColinearSegments,
    true,
  );
  router.setRoutingOption(
    Avoid.RoutingOption.nudgeSharedPathsWithCommonEndPoint,
    true,
  );
  router.setRoutingOption(
    Avoid.RoutingOption.performUnifyingNudgingPreprocessingStep,
    true,
  );
  router.setRoutingOption(
    Avoid.RoutingOption.penaliseOrthogonalSharedPathsAtConnEnds,
    true,
  );
  return router;
}

/**
 * Compute a routed polyline for a single new cable between two pins,
 * treating every existing cable + device as context so libavoid nudges
 * the new wire away from them. Returns the polyline in `left → right`
 * order (per `canonicalEndpoints`), ready to pass to `connectCable`.
 */
export async function routeNewCable(
  circuit: Circuit,
  registry: DeviceRegistry,
  from: PinId,
  to: PinId,
  wasmUrl?: string,
  params?: Partial<RoutingParams>,
): Promise<WorldPosition[]> {
  if (!avoidReady()) await loadAvoid(wasmUrl);
  const Avoid = AvoidLib.getInstance();
  const rp: RoutingParams = { ...DEFAULT_ROUTING_PARAMS, ...params };

  const { left, right, swapped } = canonicalEndpoints(from, to);
  const endA = resolveStub(circuit, registry, left, rp.stubLength);
  const endB = resolveStub(circuit, registry, right, rp.stubLength);
  if (!endA || !endB) return [];

  const router = buildRouter(Avoid, rp);

  try {
    for (const el of Object.values(circuit.elements)) {
      const def = registry[el.kind];
      if (!def) continue;
      router.addShape({
        x: el.position.x - def.size.width / 2,
        y: el.position.y - def.size.height / 2,
        width: def.size.width,
        height: def.size.height,
      });
    }

    for (const cable of Object.values(circuit.cables)) {
      const a = resolveStub(circuit, registry, cable.left, rp.stubLength);
      const b = resolveStub(circuit, registry, cable.right, rp.stubLength);
      if (!a || !b) continue;
      router.addConnector(
        {
          x: a.stub.x,
          y: a.stub.y,
          directions: sideToConnDir(Avoid, a.side, rp.forceDirection),
        },
        {
          x: b.stub.x,
          y: b.stub.y,
          directions: sideToConnDir(Avoid, b.side, rp.forceDirection),
        },
      );
    }

    const newConn = router.addConnector(
      {
        x: endA.stub.x,
        y: endA.stub.y,
        directions: sideToConnDir(Avoid, endA.side, rp.forceDirection),
      },
      {
        x: endB.stub.x,
        y: endB.stub.y,
        directions: sideToConnDir(Avoid, endB.side, rp.forceDirection),
      },
    );

    router.processTransaction();

    const route = newConn.displayRoute();
    const waypoints: WorldPosition[] = [
      endA.pin,
      ...route.map((pt) => ({ x: pt.x, y: pt.y })),
      endB.pin,
    ];
    const canonical = canonicalizeWaypoints(waypoints);
    if (swapped) return canonical.slice().reverse();
    return canonical;
  } finally {
    router.delete();
  }
}

// ---- Internal -------------------------------------------------------------

interface ResolvedStub {
  pin: WorldPosition;
  stub: WorldPosition;
  side: PinSide | undefined;
}

function resolveStub(
  circuit: Circuit,
  registry: DeviceRegistry,
  ref: PinId,
  stubLength: number,
): ResolvedStub | null {
  const pin = pinWorldPosition(circuit, registry, ref);
  if (!pin) return null;
  const el = circuit.elements[ref.element]!;
  const def = registry[el.kind]!;
  const pinDef = def.pins.find((p) => p.id === ref.pin) as
    | PinConfiguration
    | undefined;
  const side = effectivePinSide(pinDef?.side, el.flipH, el.flipV);
  const stub = stubPosition(pin, side, stubLength);
  return { pin, stub, side };
}

/**
 * If the first (or last) segment is diagonal — which happens when
 * libavoid applies a fractional nudge to a free-point endpoint — insert
 * one elbow to restore orthogonality, keeping the first segment on the
 * pin's side axis. This also guarantees the mandatory pin stub is a
 * clean straight segment.
 */
function snapStubOrthogonal(
  waypoints: WorldPosition[],
  end: "left" | "right",
  side: PinSide | undefined,
): WorldPosition[] {
  if (waypoints.length < 2) return waypoints;
  const idx = end === "left" ? 0 : waypoints.length - 1;
  const neighborIdx = end === "left" ? 1 : waypoints.length - 2;
  const pin = waypoints[idx]!;
  const neighbor = waypoints[neighborIdx]!;
  if (pin.x === neighbor.x || pin.y === neighbor.y) return waypoints;
  // Place the elbow so the segment adjacent to the pin stays on the
  // side axis (horizontal for left/right sides, vertical for top/bottom).
  const elbow: WorldPosition =
    side === "top" || side === "bottom"
      ? { x: pin.x, y: neighbor.y }
      : { x: neighbor.x, y: pin.y };
  const next = waypoints.slice();
  if (end === "left") next.splice(1, 0, elbow);
  else next.splice(next.length - 1, 0, elbow);
  return next;
}

function stubPosition(
  pin: WorldPosition,
  side: PinSide | undefined,
  stubLength: number,
): WorldPosition {
  switch (side) {
    case "left":
      return { x: pin.x - stubLength, y: pin.y };
    case "right":
      return { x: pin.x + stubLength, y: pin.y };
    case "top":
      return { x: pin.x, y: pin.y - stubLength };
    case "bottom":
      return { x: pin.x, y: pin.y + stubLength };
    default:
      return { x: pin.x, y: pin.y };
  }
}

function sideToConnDir(
  Avoid: ReturnType<typeof AvoidLib.getInstance>,
  side: PinSide | undefined,
  forceDirection: boolean,
): number {
  if (!forceDirection) return Avoid.ConnDirFlag.ConnDirAll;
  // Force libavoid to leave the stub endpoint perpendicular to the
  // device edge. Paired with a short stub (half the shape buffer),
  // this is what actually escapes the owning device's buffer zone —
  // the stub endpoint sits inside the buffer, so a free direction
  // would let libavoid route through the body. The direction flag
  // forces it to continue outward until it clears the buffer, then
  // libavoid picks the shortest orthogonal turn.
  switch (side) {
    case "left":
      return Avoid.ConnDirFlag.ConnDirLeft;
    case "right":
      return Avoid.ConnDirFlag.ConnDirRight;
    case "top":
      return Avoid.ConnDirFlag.ConnDirUp;
    case "bottom":
      return Avoid.ConnDirFlag.ConnDirDown;
    default:
      return Avoid.ConnDirFlag.ConnDirAll;
  }
}
