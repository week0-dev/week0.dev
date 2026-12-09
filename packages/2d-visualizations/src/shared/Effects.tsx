import { Show, type JSX } from "solid-js";
import { EFFECT_FILL, FEATURE_FILL } from "./config";
import type { RobotEffect } from "./types";

export function Effects(props: {
  effects?: readonly RobotEffect[];
}): JSX.Element {
  return (
    <g data-layer="effects">
      <Show when={props.effects?.includes("sleeping")}>
        <SleepingEffect />
      </Show>
    </g>
  );
}

function SleepingEffect(): JSX.Element {
  return (
    <g data-effect="sleeping" fill={EFFECT_FILL}>
      <text
        x={83}
        y={16}
        font-size="5"
        font-family="ui-sans-serif, system-ui, sans-serif"
        font-weight="600"
        text-anchor="middle"
        transform="rotate(12 83 16)"
      >
        z
      </text>
      <text
        x={89}
        y={10}
        font-size="7"
        font-family="ui-sans-serif, system-ui, sans-serif"
        font-weight="600"
        text-anchor="middle"
        transform="rotate(12 89 10)"
      >
        z
      </text>
      <text
        x={96}
        y={3}
        font-size="9"
        font-family="ui-sans-serif, system-ui, sans-serif"
        font-weight="600"
        text-anchor="middle"
        transform="rotate(12 96 3)"
      >
        z
      </text>
    </g>
  );
}
