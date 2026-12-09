// Config fields common to every robot: body, bumper, wheels, face, mouth.
// Each robot's own appendage config extends this with its own fields.

export interface SharedConfig {
  bodyWidth: number;
  bodyHeight: number;
  bodyRadius: number;
  bumperWidth: number;

  faceStrokeWidth: number;
  eyeStrokeWidth: number;

  wheelWidth: number;
  wheelHeight: number;
  wheelCornerRadius: number;
  wheelInset: number;
  swerveWheelInset: number;

  eyeSpacing: number;
  eyeOffsetY: number;
  eyeRadius: number;
  pupilRadiusClose: number;
  pupilOffsetClose: number;
  pupilRadiusFar: number;
  pupilOffsetFar: number;
  archedLidWidth: number;
  archedLidArch: number;
  mouthWidth: number;
  mouthOffsetY: number;
  mouthHeight: number;
}

export const SHARED_DEFAULT_CONFIG: SharedConfig = {
  bodyWidth: 60,
  bodyHeight: 60,
  bodyRadius: 6,
  bumperWidth: 2.5,

  faceStrokeWidth: 1.5,
  eyeStrokeWidth: 0.6,

  wheelWidth: 4,
  wheelHeight: 18,
  wheelCornerRadius: 1.5,
  wheelInset: 4.5,
  swerveWheelInset: 10,

  eyeSpacing: 16,
  eyeOffsetY: 14.5,
  eyeRadius: 4,
  pupilRadiusClose: 2.4,
  pupilOffsetClose: 0.6,
  pupilRadiusFar: 1.7,
  pupilOffsetFar: 1.8,
  archedLidWidth: 4,
  archedLidArch: 4,
  mouthWidth: 12,
  mouthOffsetY: 19.5,
  mouthHeight: 4,
};

export const BODY_CENTER = 50;

export interface Geometry {
  bodyX: number;
  bodyY: number;
  eyeLeftX: number;
  eyeRightX: number;
  eyeY: number;
  mouthLeftX: number;
  mouthRightX: number;
  mouthY: number;
  mouthControlY: number;
}

export function deriveGeometry(c: SharedConfig): Geometry {
  return {
    bodyX: BODY_CENTER - c.bodyWidth / 2,
    bodyY: BODY_CENTER - c.bodyHeight / 2,
    eyeLeftX: BODY_CENTER - c.eyeSpacing / 2,
    eyeRightX: BODY_CENTER + c.eyeSpacing / 2,
    eyeY: BODY_CENTER + c.eyeOffsetY,
    mouthLeftX: BODY_CENTER - c.mouthWidth / 2,
    mouthRightX: BODY_CENTER + c.mouthWidth / 2,
    mouthY: BODY_CENTER + c.mouthOffsetY,
    mouthControlY: BODY_CENTER + c.mouthOffsetY + c.mouthHeight,
  };
}

export const BODY_FILL = "var(--palette-app-foregroundSubtle)";
export const BUMPER_STROKE = "var(--palette-accent-danger)";
export const EYE_FILL = "var(--palette-app-foreground)";
export const FEATURE_STROKE = "var(--palette-app-backgroundOffset)";
export const FEATURE_FILL = "var(--palette-app-backgroundOffset)";
export const EFFECT_FILL = "var(--palette-app-foreground)";
export const WHEEL_FILL = "var(--palette-app-backgroundOffset)";
export const APPENDAGE_FILL = "var(--palette-app-backgroundOffset)";
export const ARM_COLOR = "var(--palette-accent-primary)";
export const ARM_INNER = "var(--palette-app-background)";
