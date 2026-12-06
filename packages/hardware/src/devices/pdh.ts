import type { PinConfiguration, DeviceConfiguration } from "../types.js";
import { CAN_H_COLOUR, CAN_L_COLOUR } from "../caricatures/palette.js";

/**
 * Power Distribution Hub. Tall format: V+/V- input and two daisy-chain
 * CAN pairs (H in / L in / H out / L out) on the top edge; 24 output
 * channels (each a +/- pair) zig-zag down the left and right sides.
 */

const WIDTH = 280;
const HEIGHT = 540;
const HALF_WIDTH = WIDTH / 2;
const HALF_HEIGHT = HEIGHT / 2;

const headerPins: PinConfiguration[] = [
  {
    id: "in+",
    label: "V+ Input",
    position: { x: -120, y: -HALF_HEIGHT },
    side: "top",
    kind: "power",
  },
  {
    id: "in-",
    label: "V- Input",
    position: { x: -70, y: -HALF_HEIGHT },
    side: "top",
    kind: "ground",
  },
  {
    id: "can-h-in",
    label: "CAN H",
    position: { x: -20, y: -HALF_HEIGHT },
    side: "top",
    kind: "can",
    color: CAN_H_COLOUR,
  },
  {
    id: "can-l-in",
    label: "CAN L",
    position: { x: 20, y: -HALF_HEIGHT },
    side: "top",
    kind: "can",
    color: CAN_L_COLOUR,
  },
  {
    id: "can-h-out",
    label: "CAN H",
    position: { x: 70, y: -HALF_HEIGHT },
    side: "top",
    kind: "can",
    color: CAN_H_COLOUR,
  },
  {
    id: "can-l-out",
    label: "CAN L",
    position: { x: 110, y: -HALF_HEIGHT },
    side: "top",
    kind: "can",
    color: CAN_L_COLOUR,
  },
];

const OUTPUT_START_Y = -HALF_HEIGHT + 90;
const CHANNEL_STEP_Y = 18;
const PAIR_HALF = 6;

const outputPins: PinConfiguration[] = [];
for (let channel = 0; channel < 24; channel++) {
  const onLeft = channel % 2 === 1;
  const x = onLeft ? -HALF_WIDTH : HALF_WIDTH;
  const side = onLeft ? "left" : "right";
  const centerY = OUTPUT_START_Y + channel * CHANNEL_STEP_Y;
  outputPins.push({
    id: `out${channel}+`,
    label: `${channel}+`,
    position: { x, y: centerY - PAIR_HALF },
    side,
    kind: "power",
  });
  outputPins.push({
    id: `out${channel}-`,
    label: `${channel}-`,
    position: { x, y: centerY + PAIR_HALF },
    side,
    kind: "ground",
  });
}

export const pdh: DeviceConfiguration = {
  kind: "pdh",
  displayName: "Power Distribution",
  description:
    "Splits battery power across 24 fused output channels. Reports current draw over the CAN bus.",
  flippable: false,
  size: { width: WIDTH, height: HEIGHT },
  pins: [...headerPins, ...outputPins],
  configFields: [
    {
      id: "canId",
      label: "CAN ID",
      kind: "number",
      min: 0,
      max: 62,
      defaultAllocator: "next-can-id",
    },
  ],
};
