import type { DeviceConfiguration } from "../types.js";
import { PWM_COLOUR } from "../caricatures/palette.js";

export const pwmMotorController: DeviceConfiguration = {
  kind: "pwm-motor-controller",
  displayName: "PWM Motor Controller",
  description:
    "Drives a brushed DC motor from a Smart IO PWM signal. Takes 12V in, outputs variable voltage to the motor.",
  size: { width: 220, height: 120 },
  pins: [
    {
      id: "pwr+",
      label: "V+",
      position: { x: -110, y: -30 },
      side: "left",
      kind: "power",
    },
    {
      id: "pwr-",
      label: "V-",
      position: { x: -110, y: 30 },
      side: "left",
      kind: "ground",
    },
    {
      id: "pwm",
      label: "PWM",
      position: { x: 0, y: -60 },
      side: "top",
      kind: "pwm",
      color: PWM_COLOUR,
    },
    {
      id: "m+",
      label: "M+",
      position: { x: 110, y: -20 },
      side: "right",
      kind: "motor",
    },
    {
      id: "m-",
      label: "M-",
      position: { x: 110, y: 20 },
      side: "right",
      kind: "motor",
    },
  ],
};
