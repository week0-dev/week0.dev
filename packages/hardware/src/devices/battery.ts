import type { DeviceConfiguration } from "../types.js";

export const battery: DeviceConfiguration = {
  kind: "battery",
  displayName: "Battery",
  description:
    "12V sealed lead-acid battery. The only power source on the robot.",
  size: { width: 120, height: 80 },
  pins: [
    {
      id: "pos",
      label: "+",
      position: { x: -35, y: -40 },
      side: "top",
      kind: "power",
    },
    {
      id: "neg",
      label: "-",
      position: { x: 35, y: -40 },
      side: "top",
      kind: "ground",
    },
  ],
};
