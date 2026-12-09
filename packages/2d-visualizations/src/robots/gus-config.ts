import {
  SHARED_DEFAULT_CONFIG,
  type SharedConfig,
} from "../shared/config";

// Config fields that only exist on Gus (the pusher robot).
export interface PusherConfig {
  pusherOffsetX: number;
  pusherOffsetY: number;
  prongLeftX: number;
  prongRightX: number;
  prongY: number;
  prongWidth: number;
  prongHeight: number;
  curveStrokeWidth: number;
  curveLeftX: number;
  curveLeftY: number;
  curveRightX: number;
  curveRightY: number;
  curveControlLeftX: number;
  curveControlLeftY: number;
  curveControlRightX: number;
  curveControlRightY: number;
}

export const PUSHER_DEFAULT_CONFIG: PusherConfig = {
  // Scaled from the reference pusher SVG (112×53) to sit above the chassis
  // (y < 20). Prongs hang down; curve arcs up between them.
  pusherOffsetX: 0,
  pusherOffsetY: 72.5,
  prongLeftX: 37,
  prongRightX: 60,
  prongY: 2,
  prongWidth: 2.5,
  prongHeight: 14,
  curveStrokeWidth: 6,
  curveLeftX: 25,
  curveLeftY: 19,
  curveRightX: 75,
  curveRightY: 19,
  curveControlLeftX: 34,
  curveControlLeftY: 12,
  curveControlRightX: 66,
  curveControlRightY: 12,
};

export type GusConfig = SharedConfig & PusherConfig;

export const GUS_DEFAULT_CONFIG: GusConfig = {
  ...SHARED_DEFAULT_CONFIG,
  ...PUSHER_DEFAULT_CONFIG,
};

export function resolveGusConfig(override?: Partial<GusConfig>): GusConfig {
  return override ? { ...GUS_DEFAULT_CONFIG, ...override } : GUS_DEFAULT_CONFIG;
}
