import type { KipArm, RobotEffect, RobotFace } from "@week0/2d-visualizations";
import type { OptionSchema } from "./schema";

// A pose is a target configuration over the non-drive slots. `arm` and `face`
// stay optional so a driver can touch just one slot; `effects` is always an
// explicit array (use [] to clear) so pose authors never leave the sleeping
// state ambiguous.
export interface KipPose {
  arm?: KipArm;
  face?: RobotFace;
  effects: readonly RobotEffect[];
}

export interface KipPoseDescriptor<
  P extends Record<string, unknown> = Record<string, unknown>,
> {
  id: string;
  name: string;
  description: string;
  params: OptionSchema;
  build: (params: P) => KipPose;
}

// Shorthand for defining a pose descriptor without re-asserting generics.
function pose<P extends Record<string, unknown>>(
  desc: KipPoseDescriptor<P>,
): KipPoseDescriptor<P> {
  return desc;
}

export const kipPoses = {
  stowed: pose({
    id: "kip.pose.stowed",
    name: "Stowed",
    description: "Arm tucked at the side, eyes closed, Z's floating.",
    params: {},
    build: () => ({
      arm: { kind: "on", base: 280, joint: 165 },
      face: { kind: "asleep" },
      effects: ["sleeping"],
    }),
  }),

  onGuard: pose({
    id: "kip.pose.on-guard",
    name: "On Guard",
    description: "Partial arm raise, eyes forward — the wake-up midpoint.",
    params: {},
    build: () => ({
      arm: { kind: "on", base: 20, joint: 70 },
      face: { kind: "looking-close", gaze: 0 },
      effects: [],
    }),
  }),

  alert: pose<{ gaze: number; variant: "close" | "far" }>({
    id: "kip.pose.alert",
    name: "Alert",
    description: "Arm straight up, eyes tracking a target direction.",
    params: {
      gaze: { type: "number", default: 0, min: 0, max: 360, step: 5 },
      variant: {
        type: "enum",
        default: "close",
        options: ["close", "far"] as const,
      },
    },
    build: ({ gaze, variant }) => ({
      arm: { kind: "on", base: 0, joint: 0 },
      face: { kind: variant === "far" ? "looking-far" : "looking-close", gaze },
      effects: [],
    }),
  }),

  waving: pose<{ gaze: number }>({
    id: "kip.pose.waving",
    name: "Waving",
    description: "Arm folded back in a wave, eyes tracking the greeting.",
    params: {
      gaze: { type: "number", default: 45, min: 0, max: 360, step: 5 },
    },
    build: ({ gaze }) => ({
      arm: { kind: "on", base: 90, joint: 270 },
      face: { kind: "looking-close", gaze },
      effects: [],
    }),
  }),

  armDown: pose({
    id: "kip.pose.arm-down",
    name: "Arm Down",
    description: "Arm resting by the side, eyes satisfied.",
    params: {},
    build: () => ({
      arm: { kind: "on", base: 180, joint: 180 },
      face: { kind: "satisfied" },
      effects: [],
    }),
  }),

  reachingRight: pose({
    id: "kip.pose.reaching-right",
    name: "Reaching Right",
    description: "Arm extended horizontally, eyes forward.",
    params: {},
    build: () => ({
      arm: { kind: "on", base: 90, joint: 0 },
      face: { kind: "looking-close", gaze: 90 },
      effects: [],
    }),
  }),
} as const satisfies Record<string, KipPoseDescriptor<any>>;

export type KipPoseName = keyof typeof kipPoses;

export function listKipPoses(): readonly KipPoseDescriptor<any>[] {
  return Object.values(kipPoses) as readonly KipPoseDescriptor<any>[];
}
