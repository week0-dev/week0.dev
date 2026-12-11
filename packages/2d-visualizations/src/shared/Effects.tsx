import { Show, type JSX } from "solid-js";
import { EFFECT_FILL } from "./config";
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

// A single Z node that external animations (see @week0/animations) target via
// [data-effect="sleeping-z"]. Rendered with opacity 0 so nothing flashes
// before the animation attaches on client hydration.
function SleepingEffect(): JSX.Element {
  return (
    <g data-effect="sleeping" fill={EFFECT_FILL}>
      <text
        data-effect="sleeping-z"
        x={84}
        y={16}
        font-size="7"
        font-family="ui-sans-serif, system-ui, sans-serif"
        font-weight="600"
        text-anchor="middle"
        transform="rotate(12 84 16)"
        opacity="0"
      >
        z
      </text>
    </g>
  );
}
