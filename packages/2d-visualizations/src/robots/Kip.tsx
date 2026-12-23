import { createMemo, Show, type JSX } from "solid-js";
import { Chassis } from "../shared/Chassis";
import {
  ARM_COLOR,
  ARM_INNER,
  deriveGeometry,
  type Geometry,
} from "../shared/config";
import { Effects } from "../shared/Effects";
import { FaceLayer } from "../shared/Face";
import type { RobotDrive, RobotEffect, RobotFace } from "../shared/types";
import {
  KIP_DEFAULT_CONFIG,
  resolveKipConfig,
  type KipConfig,
} from "./kip-config";

export type KipArm =
  { kind: "off" } | { kind: "on"; base: number; joint: number };

export interface KipProps {
  drive: RobotDrive;
  face: RobotFace;
  arm: KipArm;
  effects?: readonly RobotEffect[];
  config?: Partial<KipConfig>;
  size?: number;
  class?: string;
}

function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function Kip(props: KipProps): JSX.Element {
  const config = createMemo(() => resolveKipConfig(props.config));
  const geom = createMemo(() => deriveGeometry(config()));

  // where tf does this 50 come from?
  const shoulder = createMemo(() => ({
    x: 50 + config().shoulderOffsetX,
    y: 50 + config().shoulderOffsetY,
  }));

  return (
    <svg
      // TODO: document what the viewbox means here
      viewBox="-75 -75 250 250"
      width={props.size}
      height={props.size}
      class={props.class}
      style={
        props.size === undefined
          ? { width: "100%", height: "100%", display: "block" }
          : undefined
      }
      // TODO: what shape rendering makes sense?
      shape-rendering="auto"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Kip the robot"
    >
      <Show when={props.arm.kind === "on" ? props.arm : null}>
        {(arm) => (
          <ArmShadow
            base={arm().base}
            joint={arm().joint}
            shoulder={shoulder()}
            config={config()}
          />
        )}
      </Show>

      <Chassis drive={props.drive} config={config()} geom={geom()} />
      <FaceLayer face={props.face} config={config()} geom={geom()} />

      <Show when={props.arm.kind === "on" ? props.arm : null}>
        {(arm) => (
          <Arm
            base={arm().base}
            joint={arm().joint}
            shoulder={shoulder()}
            config={config()}
          />
        )}
      </Show>

      <Effects effects={props.effects} />
    </svg>
  );
}

interface ArmJoints {
  elbow: { x: number; y: number };
  end: { x: number; y: number };
}

function armJoints(
  base: number,
  joint: number,
  shoulderX: number,
  shoulderY: number,
  linkLength: number,
): ArmJoints {
  const upper = radians(base);
  const lower = radians(base + joint);
  const elbow = {
    x: shoulderX + linkLength * Math.sin(upper),
    y: shoulderY - linkLength * Math.cos(upper),
  };
  const end = {
    x: elbow.x + linkLength * Math.sin(lower),
    y: elbow.y - linkLength * Math.cos(lower),
  };
  return { elbow, end };
}

function Arm(props: {
  base: number;
  joint: number;
  shoulder: { x: number; y: number };
  config: KipConfig;
}): JSX.Element {
  const joints = createMemo(() =>
    armJoints(
      props.base,
      props.joint,
      props.shoulder.x,
      props.shoulder.y,
      props.config.armLinkLength,
    ),
  );
  return (
    <g data-layer="arm">
      <ArmSkeleton
        elbow={joints().elbow}
        end={joints().end}
        shoulder={props.shoulder}
        config={props.config}
        opacity={1}
      />
    </g>
  );
}

function ArmShadow(props: {
  base: number;
  joint: number;
  shoulder: { x: number; y: number };
  config: KipConfig;
}): JSX.Element {
  const joints = createMemo(() =>
    armJoints(
      props.base,
      props.joint,
      props.shoulder.x,
      props.shoulder.y,
      props.config.armLinkLength,
    ),
  );
  return (
    <g
      data-layer="arm-shadow"
      transform={`translate(${props.config.armShadowOffset} ${props.config.armShadowOffset})`}
    >
      <ArmSkeleton
        elbow={joints().elbow}
        end={joints().end}
        shoulder={props.shoulder}
        config={props.config}
        opacity={props.config.armShadowOpacity}
      />
    </g>
  );
}

function ArmSkeleton(props: {
  elbow: { x: number; y: number };
  end: { x: number; y: number };
  shoulder: { x: number; y: number };
  config: KipConfig;
  opacity: number;
}): JSX.Element {
  const gripper = createMemo(() => {
    const { elbow, end } = props;

    const dx = end.x - elbow.x;
    const dy = end.y - elbow.y;

    const len = Math.hypot(dx, dy) || 1;

    const ux = dx / len;
    const uy = dy / len;

    const px = -uy;
    const py = ux;

    const prongLen = props.config.armGripperLength;
    const spread = props.config.armGripperSpread;

    const tipL = {
      x: end.x + ux * prongLen - px * spread,
      y: end.y + uy * prongLen - py * spread,
    };

    const tipR = {
      x: end.x + ux * prongLen + px * spread,
      y: end.y + uy * prongLen + py * spread,
    };

    return { tipL, tipR };
  });

  return (
    <g opacity={props.opacity}>
      <line
        x1={props.shoulder.x}
        y1={props.shoulder.y}
        x2={props.elbow.x}
        y2={props.elbow.y}
        stroke={ARM_COLOR}
        stroke-width={props.config.armStrokeWidth}
        stroke-linecap="round"
      />
      <line
        x1={props.elbow.x}
        y1={props.elbow.y}
        x2={props.end.x}
        y2={props.end.y}
        stroke={ARM_COLOR}
        stroke-width={props.config.armStrokeWidth}
        stroke-linecap="round"
      />
      <line
        x1={props.end.x}
        y1={props.end.y}
        x2={gripper().tipL.x}
        y2={gripper().tipL.y}
        stroke={ARM_COLOR}
        stroke-width={props.config.armGripperStrokeWidth}
        stroke-linecap="round"
      />
      <line
        x1={props.end.x}
        y1={props.end.y}
        x2={gripper().tipR.x}
        y2={gripper().tipR.y}
        stroke={ARM_COLOR}
        stroke-width={props.config.armGripperStrokeWidth}
        stroke-linecap="round"
      />
      <circle
        cx={props.shoulder.x}
        cy={props.shoulder.y}
        r={props.config.armJointRadius}
        fill={ARM_COLOR}
      />
      <circle
        cx={props.shoulder.x}
        cy={props.shoulder.y}
        r={props.config.armJointInnerRadius}
        fill={ARM_INNER}
      />
      <circle
        cx={props.elbow.x}
        cy={props.elbow.y}
        r={props.config.armJointRadius}
        fill={ARM_COLOR}
      />
      <circle
        cx={props.elbow.x}
        cy={props.elbow.y}
        r={props.config.armJointInnerRadius}
        fill={ARM_INNER}
      />
      <circle
        cx={props.end.x}
        cy={props.end.y}
        r={props.config.armJointRadius * 0.63}
        fill={ARM_COLOR}
      />
      <circle
        cx={props.end.x}
        cy={props.end.y}
        r={props.config.armJointInnerRadius * 0.61}
        fill={ARM_INNER}
      />
    </g>
  );
}
