import { Show, type JSX } from "solid-js";
import {
  BODY_CENTER,
  FEATURE_STROKE,
  type Geometry,
  type SharedConfig,
} from "./config";
import type { RobotMouth } from "./types";

export function MouthLayer(props: {
  mouth: RobotMouth;
  config: SharedConfig;
  geom: Geometry;
}): JSX.Element {
  return (
    <g data-layer="mouth">
      <Show when={props.mouth.kind === "smile"}>
        <SmileMouth config={props.config} geom={props.geom} />
      </Show>
    </g>
  );
}

function SmileMouth(props: {
  config: SharedConfig;
  geom: Geometry;
}): JSX.Element {
  const d = () =>
    `M ${props.geom.mouthLeftX} ${props.geom.mouthY} Q ${BODY_CENTER} ${props.geom.mouthControlY} ${props.geom.mouthRightX} ${props.geom.mouthY}`;
  return (
    <path
      d={d()}
      fill="none"
      stroke={FEATURE_STROKE}
      stroke-width={props.config.faceStrokeWidth}
      stroke-linecap="round"
    />
  );
}
