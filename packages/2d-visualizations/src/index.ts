// Shared types used by every robot
export type {
  RobotDrive,
  RobotEffect,
  RobotFace,
  RobotMouth,
} from "./shared/types";

// Shared variants
export {
  driveVariants,
  effectsVariants,
  faceVariants,
  gazeDirections,
  mouthVariants,
  type DriveVariantName,
  type EffectsVariantName,
  type FaceVariantName,
  type GazeDirectionName,
  type MouthVariantName,
} from "./variants";

// Kip (arm robot)
export { Kip, type KipArm, type KipProps } from "./robots/Kip";
export {
  KIP_DEFAULT_CONFIG,
  resolveKipConfig,
  type KipConfig,
} from "./robots/kip-config";
export { armVariants, type ArmVariantName } from "./robots/kip-variants";

// Gus (pusher robot)
export { Gus, type GusProps, type GusPusher } from "./robots/Gus";
export {
  GUS_DEFAULT_CONFIG,
  resolveGusConfig,
  type GusConfig,
} from "./robots/gus-config";
export { pusherVariants, type PusherVariantName } from "./robots/gus-variants";
