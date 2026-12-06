import type {
  Cable,
  Circuit,
  DeviceRegistry,
  PinConfiguration,
  PinKind,
} from "../types.js";

// Hardware builder palette. Every value is a `var(--palette-*)`
// reference into the global theme — the same CSS custom properties
// that `@learnrobotics/themes` writes under `[data-palette="…"]` and
// that `web/src/styles.css` exposes via Tailwind role utilities. No
// raw hex literals here (or anywhere in the hardware package). Add a
// new role in `styles.css` + themes before inventing a one-off.
//
// Role picks for the pin kinds lean on the diagnostic family, which
// has conventional light/dark pairs:
//   power    → error      (red: supply)
//   ground   → foregroundSubtle (muted: common return)
//   can      → warning    (yellow: default CAN L, CAN H overridden to success)
//   pwm      → info       (blue: data/signal)
//   motor    → accent.danger (orange-ish red: downstream power)
//   signal   → accent.primary

export const DEVICE_BODY_FILL = "var(--palette-app-backgroundOffset)";
export const DEVICE_BODY_STROKE = "var(--palette-app-border)";
export const DEVICE_LABEL_FILL = "var(--palette-app-foreground)";

export const WIRE_STROKE = "var(--palette-app-foregroundMuted)";
export const PIN_STROKE = "var(--palette-app-background)";

export const PIN_KIND_COLOUR: Record<PinKind, string> = {
  power: "var(--palette-diagnostic-errorForeground)",
  ground: "var(--palette-app-foregroundSubtle)",
  can: "var(--palette-diagnostic-warningForeground)",
  pwm: "var(--palette-diagnostic-infoForeground)",
  motor: "var(--palette-diagnostic-warningForeground)",
  signal: "var(--palette-accent-primary)",
};

// Pin-colour overrides for the H/L convention on CAN wires — green for
// CAN H, yellow for CAN L — kept distinct from the `can` kind default
// so the two wires in a pair stay telegraphically different.
export const CAN_H_COLOUR = "var(--palette-diagnostic-successForeground)";
export const CAN_L_COLOUR = "var(--palette-diagnostic-warningForeground)";

// PWM signal line — foreground colour so it reads as a "live wire" on
// either theme (bright on dark, dark on light).
export const PWM_COLOUR = "var(--palette-app-foreground)";

export const PIN_LABEL_FILL = "var(--palette-app-foregroundMuted)";

// Chrome colour tokens for the builder shell (palette/canvas/buttons/
// menus/banners). Same palette as the SVG scene, grouped so the editor
// files don't duplicate `var(--palette-…)` strings. Hover tints use
// `color-mix()` so they track the active palette instead of being
// hard-coded dark-theme opacities.
export const CHROME = {
  surface: "var(--palette-app-background)",
  surfaceOffset: "var(--palette-app-backgroundOffset)",
  border: "var(--palette-app-border)",
  text: "var(--palette-app-foreground)",
  textMuted: "var(--palette-app-foregroundMuted)",
  textSubtle: "var(--palette-app-foregroundSubtle)",
  accent: "var(--palette-accent-primary)",
  danger: "var(--palette-accent-danger)",
  accentSoft:
    "color-mix(in srgb, var(--palette-accent-primary) 20%, transparent)",
  hoverNeutral:
    "color-mix(in srgb, var(--palette-app-foreground) 10%, transparent)",
  hoverDanger:
    "color-mix(in srgb, var(--palette-accent-danger) 25%, transparent)",
} as const;

/**
 * Resolve the stroke colour for a cable: look up the left endpoint's
 * pin (canonical ordering makes this deterministic) and return its
 * `color` override or the `PinKind` palette entry. Falls back to
 * `WIRE_STROKE` when either endpoint can't be resolved (dangling
 * cable, unknown kind). Both endpoints usually share a pin kind for
 * valid circuits; the validator warns via `PIN_KIND_MISMATCH` when
 * they don't.
 */
export function cableColor(
  cable: Cable,
  circuit: Circuit,
  registry: DeviceRegistry,
): string {
  const pin = leftPinConfig(cable, circuit, registry);
  if (!pin) return WIRE_STROKE;
  return pin.color ?? PIN_KIND_COLOUR[pin.kind];
}

/**
 * Stroke style for a cable: colour from the left endpoint's pin, plus
 * a dash pattern when the cable connects to a ground pin (either end).
 * The dash pattern is a schematic convention that visually distinguishes
 * return/ground current from supply/signal lines.
 */
export interface CableStyle {
  color: string;
  dashArray?: string;
}

export function cableStyle(
  cable: Cable,
  circuit: Circuit,
  registry: DeviceRegistry,
): CableStyle {
  const color = cableColor(cable, circuit, registry);
  const leftKind = leftPinConfig(cable, circuit, registry)?.kind;
  const rightKind = rightPinConfig(cable, circuit, registry)?.kind;
  const dashArray =
    leftKind === "ground" || rightKind === "ground" ? "6 4" : undefined;
  return { color, dashArray };
}

function leftPinConfig(
  cable: Cable,
  circuit: Circuit,
  registry: DeviceRegistry,
): PinConfiguration | undefined {
  return pinConfig(circuit, registry, cable.left.element, cable.left.pin);
}

function rightPinConfig(
  cable: Cable,
  circuit: Circuit,
  registry: DeviceRegistry,
): PinConfiguration | undefined {
  return pinConfig(circuit, registry, cable.right.element, cable.right.pin);
}

function pinConfig(
  circuit: Circuit,
  registry: DeviceRegistry,
  elementId: string,
  pinId: string,
): PinConfiguration | undefined {
  const el = circuit.elements[elementId];
  if (!el) return undefined;
  const def = registry[el.kind];
  if (!def) return undefined;
  return def.pins.find((p) => p.id === pinId);
}
