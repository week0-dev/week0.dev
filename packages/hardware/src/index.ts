// @learnrobotics/hardware — pure data layer for the hardware builder.
// No Solid, no SVG, no editor. Types + registry + circuit helpers +
// validators + serialization. The editor layer consumes all of this.

export type {
  Cable,
  Circuit,
  ConfigFieldSpec,
  DeviceConfiguration,
  DeviceRegistry,
  HardwareElement,
  HardwareKind,
  LocalPosition,
  LocalSize,
  PinConfiguration,
  PinId,
  PinKind,
  PinSide,
  Uuid,
  WorldPosition,
} from "./types.js";

export { DEVICES } from "./registry.js";
export { newUuid } from "./uuid.js";

export {
  DEFAULT_AUTO_LAYOUT_PARAMS,
  autoLayoutCircuit,
  autoWireCircuit,
  type AutoLayoutParams,
  cableBetween,
  canonicalEndpoints,
  canonicalizeWaypoints,
  connectCable,
  createCircuit,
  effectivePinLocal,
  effectivePinSide,
  moveElement,
  nextAvailableCanId,
  pinWorldPosition,
  placeElement,
  placeElementWithDefaults,
  removeCable,
  removeElement,
  shiftCableEndpoint,
  type CanonicalEndpoints,
  type ConnectCableResult,
  type PlaceElementResult,
} from "./circuit.js";

export {
  validateCircuit,
  validateDeviceConfiguration,
  validateDeviceRegistry,
  type Issue,
  type IssueCode,
} from "./validation.js";

export { fromJSON, toJSON, type ParseResult } from "./serialize.js";

export {
  DEFAULT_ROUTING_PARAMS,
  avoidReady,
  loadAvoid,
  routeCircuit,
  routeNewCable,
  type RoutingParams,
} from "./routing.js";

export {
  CircuitPreview,
  Generic,
  computeContentBounds,
  type Camera,
  type CircuitPreviewProps,
  type GenericProps,
} from "./caricatures/index.js";

export { basicDrivetrain } from "./fixtures.js";

export {
  HardwareCanvas,
  Palette,
  type HardwareCanvasProps,
  type PaletteProps,
  type WireMenuAction,
} from "./editor/index.js";
