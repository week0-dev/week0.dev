// Variants reusable across robots. Each robot-specific appendage (Kip's
// arm, Gus's pusher) lives in that robot's own *-variants.ts file.

import type {
  RobotDrive,
  RobotEffect,
  RobotFace,
  RobotMouth,
} from "./shared/types";

export const driveVariants = {
  fixed: { kind: "fixed" },
  swerveForward: {
    kind: "swerve",
    topLeft: 0,
    topRight: 0,
    bottomLeft: 0,
    bottomRight: 0,
  },
  swerveAll45: {
    kind: "swerve",
    topLeft: 45,
    topRight: 45,
    bottomLeft: 45,
    bottomRight: 45,
  },
  swerveRotate: {
    kind: "swerve",
    topLeft: 45,
    topRight: 135,
    bottomLeft: 315,
    bottomRight: 225,
  },
  swerveStrafe: {
    kind: "swerve",
    topLeft: 90,
    topRight: 90,
    bottomLeft: 90,
    bottomRight: 90,
  },
} as const satisfies Record<string, RobotDrive>;

export type DriveVariantName = keyof typeof driveVariants;

export const faceVariants = {
  none: { kind: "none" },
  asleep: { kind: "asleep" },
  satisfied: { kind: "satisfied" },
  "looking-close": { kind: "looking-close", gaze: 0 },
  "looking-far": { kind: "looking-far", gaze: 0 },
} as const satisfies Record<string, RobotFace>;

export type FaceVariantName = keyof typeof faceVariants;

export const gazeDirections = {
  forward: 0,
  upRight: 45,
  right: 90,
  downRight: 135,
  down: 180,
  downLeft: 225,
  left: 270,
  upLeft: 315,
} as const satisfies Record<string, number>;

export type GazeDirectionName = keyof typeof gazeDirections;

export const mouthVariants = {
  none: { kind: "none" },
  smile: { kind: "smile" },
} as const satisfies Record<string, RobotMouth>;

export type MouthVariantName = keyof typeof mouthVariants;

export const effectsVariants = {
  none: [] as readonly RobotEffect[],
  sleeping: ["sleeping"] as readonly RobotEffect[],
} as const satisfies Record<string, readonly RobotEffect[]>;

export type EffectsVariantName = keyof typeof effectsVariants;
