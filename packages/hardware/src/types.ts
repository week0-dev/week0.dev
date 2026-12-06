// ---- Coordinate spaces -----------------------------------------------------

/** Canvas-world coordinates: element positions, cable waypoints. */
export interface WorldPosition {
  x: number;
  y: number;
}

/**
 * Element-local coordinates: offset from an element's center, in the same
 * world units. Used by pin positions inside a `DeviceConfiguration`.
 */
export interface LocalPosition {
  x: number;
  y: number;
}

/** Bounding box of a device caricature, in world units. */
export interface LocalSize {
  width: number;
  height: number;
}

// ---- Device-level (static, registry-defined) ------------------------------

export type HardwareKind =
  | "systemcore-simple"
  | "pdh"
  | "pwm-motor-controller"
  | "dc-motor"
  | "battery";

/**
 * Loose compatibility tag used for pin colouring and the
 * `PIN_KIND_MISMATCH` warning. Two pins with the same `kind` can be
 * wired without a warning; different kinds flag (but don't block).
 */
export type PinKind = "power" | "ground" | "can" | "pwm" | "motor" | "signal";

/** Which edge of the device body a pin sits on. Caricature layout hint. */
export type PinSide = "left" | "right" | "top" | "bottom";

export interface PinConfiguration {
  /** Stable id used by cables and circuit JSON. Unique within a device. */
  id: string;
  /** Optional human label drawn on the caricature. */
  label?: string;
  /**
   * Optional colour override for the pin glyph. Falls back to the
   * `PinKind` palette entry. Use for pins where visual colour is a
   * real-world convention (CAN H green, CAN L yellow, battery leads)
   * rather than adding a new `PinKind`. Must be a value from
   * `caricatures/palette.ts` — no inline hex literals in device files.
   */
  color?: string;
  /** Offset from the element's center, in world units. */
  position: LocalPosition;
  /** Caricature-only. Not used by wire routing (wires are user-drawn). */
  side?: PinSide;
  kind: PinKind;
}

/**
 * A single configurable field rendered inside a device caricature.
 * `kind: "number"` renders as an HTML number input with increment /
 * decrement arrows; `kind: "text"` as a plain text input. Values live
 * on `HardwareElement.config[id]` as strings in both cases.
 */
export interface ConfigFieldSpec {
  /** Key under `HardwareElement.config`. */
  id: string;
  label: string;
  kind: "text" | "number";
  /** `number`-only: lower / upper bounds applied as HTML attributes. */
  min?: number;
  max?: number;
  /**
   * When set to `"next-can-id"`, `placeElementWithDefaults` fills this
   * field with the lowest positive integer not already used by an
   * element of the same `HardwareKind` in the circuit.
   */
  defaultAllocator?: "next-can-id";
  /** Static default when no `defaultAllocator`. */
  default?: string;
  placeholder?: string;
}

export interface DeviceConfiguration {
  kind: HardwareKind;
  displayName: string;
  /**
   * Short human description of the device, surfaced in the palette so
   * new users know what each component actually does. One or two
   * sentences max — not pedagogy, just a label-extension.
   */
  description?: string;
  /**
   * Whether the user may flip this device via the context menu, and
   * whether auto-layout is allowed to flip it. Defaults to `true`.
   * Set `false` for devices whose physical layout is opinionated and
   * shouldn't be mirrored (e.g. the PDH's 24 fused outputs are
   * numbered left-to-right in a conventional way).
   */
  flippable?: boolean;
  size: LocalSize;
  pins: PinConfiguration[];
  /** Optional fields rendered inside the caricature body. */
  configFields?: ConfigFieldSpec[];
}

export type DeviceRegistry = Record<HardwareKind, DeviceConfiguration>;

// ---- Runtime circuit (serialized) -----------------------------------------

export type Uuid = string;

/** Fully-qualified pin reference: which element, which pin on it. */
export interface PinId {
  element: Uuid;
  pin: string;
}

export interface HardwareElement {
  kind: HardwareKind;
  position: WorldPosition;
  /**
   * Flip the caricature + pin layout across the vertical axis
   * (left/right swap). Device bodies are rectangles, so flipping just
   * mirrors pin positions' x and swaps `left` / `right` pin sides.
   */
  flipH?: boolean;
  /**
   * Flip across the horizontal axis (top/bottom swap). Mirrors pin
   * positions' y and swaps `top` / `bottom` sides.
   */
  flipV?: boolean;
  /**
   * Per-kind configuration values keyed by `ConfigFieldSpec.id`.
   * Rendered as text inputs inside the device body when the kind's
   * `DeviceConfiguration.configFields` is non-empty. String-typed for
   * v0 (CAN IDs, labels); numeric parsing is caller's problem.
   */
  config: Record<string, string>;
  /**
   * Adjacency index: pin id on this element -> cable ids wired to it.
   * List (not single) because a bus pin (battery+, PDH out+) can fan out.
   * The authoritative endpoint data lives on the cable; this map is kept
   * in sync by `document.ts` helpers and verified by `validateCircuit`.
   */
  connections: Record<string, Uuid[]>;
}

export interface Cable {
  /**
   * Canonical ordering: `left.element` lex-sorts <= `right.element`,
   * tie-broken by pin id. Not spatial — a cable can run top-to-bottom.
   * Keeps `toJSON` byte-deterministic.
   */
  left: PinId;
  right: PinId;
  /**
   * Orthogonal polyline from `left`'s pin position to `right`'s.
   * Length >= 2. For every consecutive pair, either `x` or `y` is equal.
   * `waypoints[0]` co-locates with `left`'s pin world position;
   * `waypoints[last]` with `right`'s.
   */
  waypoints: WorldPosition[];
}

export interface Circuit {
  version: 1;
  elements: Record<Uuid, HardwareElement>;
  cables: Record<Uuid, Cable>;
}
