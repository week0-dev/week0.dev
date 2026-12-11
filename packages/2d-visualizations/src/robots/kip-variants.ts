import type { KipArm } from "./Kip";

export const armVariants = {
  off: { kind: "off" },
  straightUp: { kind: "on", base: 0, joint: 0 },
  bentUpRight: { kind: "on", base: 45, joint: 90 },
  reachingRight: { kind: "on", base: 90, joint: 0 },
  wavingRight: { kind: "on", base: 90, joint: 270 },
  stowed: { kind: "on", base: 280, joint: 165 },
} as const satisfies Record<string, KipArm>;

export type ArmVariantName = keyof typeof armVariants;
