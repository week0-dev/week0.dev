import { createMemo, Show, type JSX } from "solid-js";
import {
  EYE_FILL,
  FEATURE_FILL,
  FEATURE_STROKE,
  type Geometry,
  type SharedConfig,
} from "./config";
import type { RobotFace } from "./types";

function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function FaceLayer(props: {
  face: RobotFace;
  config: SharedConfig;
  geom: Geometry;
}): JSX.Element {
  return (
    <g data-layer="face">
      <Show when={props.face.kind === "satisfied"}>
        <ArchedEyesFace
          kind="satisfied"
          config={props.config}
          geom={props.geom}
        />
      </Show>
      <Show when={props.face.kind === "asleep"}>
        <ArchedEyesFace kind="asleep" config={props.config} geom={props.geom} />
      </Show>
      <Show when={props.face.kind === "looking-close" ? props.face : null}>
        {(face) => (
          <LookingFace
            gaze={face().gaze}
            variant="close"
            config={props.config}
            geom={props.geom}
          />
        )}
      </Show>
      <Show when={props.face.kind === "looking-far" ? props.face : null}>
        {(face) => (
          <LookingFace
            gaze={face().gaze}
            variant="far"
            config={props.config}
            geom={props.geom}
          />
        )}
      </Show>
    </g>
  );
}

function ArchedEyesFace(props: {
  kind: "satisfied" | "asleep";
  config: SharedConfig;
  geom: Geometry;
}): JSX.Element {
  // satisfied = ∩ (ends droop down from a raised peak)
  // asleep    = ∪ (ends lift up from a valley)
  const controlY = () =>
    props.kind === "satisfied"
      ? props.geom.eyeY - props.config.archedLidArch
      : props.geom.eyeY + props.config.archedLidArch;
  const leftLid = () =>
    `M ${props.geom.eyeLeftX - props.config.archedLidWidth} ${props.geom.eyeY} Q ${props.geom.eyeLeftX} ${controlY()} ${props.geom.eyeLeftX + props.config.archedLidWidth} ${props.geom.eyeY}`;
  const rightLid = () =>
    `M ${props.geom.eyeRightX - props.config.archedLidWidth} ${props.geom.eyeY} Q ${props.geom.eyeRightX} ${controlY()} ${props.geom.eyeRightX + props.config.archedLidWidth} ${props.geom.eyeY}`;
  return (
    <g data-face={props.kind}>
      <path
        d={leftLid()}
        fill="none"
        stroke={FEATURE_STROKE}
        stroke-width={props.config.faceStrokeWidth}
        stroke-linecap="round"
      />
      <path
        d={rightLid()}
        fill="none"
        stroke={FEATURE_STROKE}
        stroke-width={props.config.faceStrokeWidth}
        stroke-linecap="round"
      />
    </g>
  );
}

function LookingFace(props: {
  gaze: number;
  variant: "close" | "far";
  config: SharedConfig;
  geom: Geometry;
}): JSX.Element {
  const pupilRadius = () =>
    props.variant === "close"
      ? props.config.pupilRadiusClose
      : props.config.pupilRadiusFar;
  const pupilOffset = () =>
    props.variant === "close"
      ? props.config.pupilOffsetClose
      : props.config.pupilOffsetFar;

  const pupilDelta = createMemo(() => {
    const theta = radians(props.gaze);
    return {
      dx: Math.sin(theta) * pupilOffset(),
      dy: -Math.cos(theta) * pupilOffset(),
    };
  });

  return (
    <g data-face={`looking-${props.variant}`}>
      <circle
        cx={props.geom.eyeLeftX}
        cy={props.geom.eyeY}
        r={props.config.eyeRadius}
        fill={EYE_FILL}
        stroke={FEATURE_STROKE}
        stroke-width={props.config.eyeStrokeWidth}
      />
      <circle
        cx={props.geom.eyeRightX}
        cy={props.geom.eyeY}
        r={props.config.eyeRadius}
        fill={EYE_FILL}
        stroke={FEATURE_STROKE}
        stroke-width={props.config.eyeStrokeWidth}
      />
      <circle
        cx={props.geom.eyeLeftX + pupilDelta().dx}
        cy={props.geom.eyeY + pupilDelta().dy}
        r={pupilRadius()}
        fill={FEATURE_FILL}
      />
      <circle
        cx={props.geom.eyeRightX + pupilDelta().dx}
        cy={props.geom.eyeY + pupilDelta().dy}
        r={pupilRadius()}
        fill={FEATURE_FILL}
      />
    </g>
  );
}
