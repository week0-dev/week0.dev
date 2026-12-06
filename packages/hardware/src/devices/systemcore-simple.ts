import type { DeviceConfiguration, PinConfiguration } from "../types.js";
import {
  CAN_H_COLOUR,
  CAN_L_COLOUR,
  PWM_COLOUR,
} from "../caricatures/palette.js";

const SMART_IO_COUNT = 6;
const SMART_IO_SPACING = 20;

/**
 * SystemCore Simple — primary robot controller. Four CAN pins on the
 * bottom edge arranged as two daisy-chain pairs (H in / L in / H out /
 * L out), power on the left, and six Smart IO (PWM) ports on the right
 * edge, numbered 0–5 top to bottom.
 */
export const systemcoreSimple: DeviceConfiguration = {
  kind: "systemcore-simple",
  displayName: "SystemCore Simple",
  description:
    "Main robot controller. Runs user code and talks to motor controllers over CAN or Smart IO (PWM).",
  size: { width: 260, height: 160 },
  pins: [
    {
      id: "pwr+",
      label: "V+",
      position: { x: -130, y: -20 },
      side: "left",
      kind: "power",
    },
    {
      id: "pwr-",
      label: "V-",
      position: { x: -130, y: 20 },
      side: "left",
      kind: "ground",
    },
    {
      id: "can-h-in",
      label: "CAN H",
      position: { x: -105, y: 80 },
      side: "bottom",
      kind: "can",
      color: CAN_H_COLOUR,
    },
    {
      id: "can-l-in",
      label: "CAN L",
      position: { x: -35, y: 80 },
      side: "bottom",
      kind: "can",
      color: CAN_L_COLOUR,
    },
    {
      id: "can-h-out",
      label: "CAN H",
      position: { x: 35, y: 80 },
      side: "bottom",
      kind: "can",
      color: CAN_H_COLOUR,
    },
    {
      id: "can-l-out",
      label: "CAN L",
      position: { x: 105, y: 80 },
      side: "bottom",
      kind: "can",
      color: CAN_L_COLOUR,
    },
    ...smartIoPins(),
  ],
};

function smartIoPins(): PinConfiguration[] {
  // Six Smart IO ports on the right edge, spaced evenly and centered
  // vertically on the body. ID 0 at top, 5 at bottom.
  const span = (SMART_IO_COUNT - 1) * SMART_IO_SPACING;
  const topY = -span / 2;
  return Array.from({ length: SMART_IO_COUNT }, (_, i) => ({
    id: `smart-io-${i}`,
    label: `Smart IO ${i}`,
    position: { x: 130, y: topY + i * SMART_IO_SPACING },
    side: "right" as const,
    kind: "pwm" as const,
    color: PWM_COLOUR,
  }));
}
