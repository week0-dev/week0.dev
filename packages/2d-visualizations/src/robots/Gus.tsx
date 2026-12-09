import { createMemo, Show, type JSX } from "solid-js";
import { Base } from "../shared/Base";
import { APPENDAGE_FILL, deriveGeometry } from "../shared/config";
import { Effects } from "../shared/Effects";
import { FaceLayer } from "../shared/Face";
import { MouthLayer } from "../shared/Mouth";
import type {
  RobotDrive,
  RobotEffect,
  RobotFace,
  RobotMouth,
} from "../shared/types";
import {
  GUS_DEFAULT_CONFIG,
  resolveGusConfig,
  type GusConfig,
} from "./gus-config";

export type GusPusher = { kind: "none" } | { kind: "pusher" };

export interface GusProps {
  drive: RobotDrive;
  face: RobotFace;
  mouth: RobotMouth;
  pusher: GusPusher;
  effects?: readonly RobotEffect[];
  config?: Partial<GusConfig>;
  size?: number;
  class?: string;
}

export function Gus(props: GusProps): JSX.Element {
  const config = createMemo(() => resolveGusConfig(props.config));
  const geom = createMemo(() => deriveGeometry(config()));

  return (
    <svg
      viewBox="-75 -75 250 250"
      width={props.size}
      height={props.size}
      class={props.class}
      style={
        props.size === undefined
          ? { width: "100%", height: "100%", display: "block" }
          : undefined
      }
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Gus the robot"
    >
      <Base drive={props.drive} config={config()} geom={geom()} />
      <FaceLayer face={props.face} config={config()} geom={geom()} />
      <MouthLayer mouth={props.mouth} config={config()} geom={geom()} />

      <Show when={props.pusher.kind === "pusher"}>
        <PusherLayer config={config()} />
      </Show>

      <Effects effects={props.effects} />
    </svg>
  );
}

function PusherLayer(props: { config: GusConfig }): JSX.Element {
  const c = () => props.config;
  const curvePath = () =>
    `M ${c().curveLeftX} ${c().curveLeftY} C ${c().curveControlLeftX} ${c().curveControlLeftY} ${c().curveControlRightX} ${c().curveControlRightY} ${c().curveRightX} ${c().curveRightY}`;
  return (
    <g
      data-layer="pusher"
      transform={`translate(${c().pusherOffsetX} ${c().pusherOffsetY})`}
    >
      <rect
        x={c().prongLeftX}
        y={c().prongY}
        width={c().prongWidth}
        height={c().prongHeight}
        fill={APPENDAGE_FILL}
      />
      <rect
        x={c().prongRightX}
        y={c().prongY}
        width={c().prongWidth}
        height={c().prongHeight}
        fill={APPENDAGE_FILL}
      />
      <path
        d={curvePath()}
        fill="none"
        stroke={APPENDAGE_FILL}
        stroke-width={c().curveStrokeWidth}
        stroke-linecap="round"
      />
    </g>
  );
}
