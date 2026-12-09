import {
  SHARED_DEFAULT_CONFIG,
  type SharedConfig,
} from "../shared/config";

// Config fields that only exist on Kip (the arm robot).
export interface ArmConfig {
  armStrokeWidth: number;
  armGripperStrokeWidth: number;
  shoulderOffsetX: number;
  shoulderOffsetY: number;
  armLinkLength: number;
  armJointRadius: number;
  armJointInnerRadius: number;
  armGripperLength: number;
  armGripperSpread: number;
  armShadowOffset: number;
  armShadowOpacity: number;
}

export const ARM_DEFAULT_CONFIG: ArmConfig = {
  armStrokeWidth: 5.75,
  armGripperStrokeWidth: 2,
  shoulderOffsetX: 0,
  shoulderOffsetY: 0,
  armLinkLength: 53,
  armJointRadius: 4.75,
  armJointInnerRadius: 2,
  armGripperLength: 5.3,
  armGripperSpread: 2.3,
  armShadowOffset: 2,
  armShadowOpacity: 0.25,
};

export type KipConfig = SharedConfig & ArmConfig;

export const KIP_DEFAULT_CONFIG: KipConfig = {
  ...SHARED_DEFAULT_CONFIG,
  ...ARM_DEFAULT_CONFIG,
};

export function resolveKipConfig(override?: Partial<KipConfig>): KipConfig {
  return override ? { ...KIP_DEFAULT_CONFIG, ...override } : KIP_DEFAULT_CONFIG;
}
