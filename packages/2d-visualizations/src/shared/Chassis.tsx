import { createMemo, For, Show, type JSX } from "solid-js";
import {
  BODY_FILL,
  BUMPER_STROKE,
  WHEEL_FILL,
  type Geometry,
  type SharedConfig,
} from "./config";
import type { RobotDrive } from "./types";

// TODO: i have a cool idea for a animation on the new animated landing where
// it animates from fixed to swerve with a simple lerp, would love to see this be
// a little bit more dynamic, could straight up just have a preset for it with a dynamic
// percentage that lerps between the two? prob easier to have a shared Wheel component
// and then expose fixed/swerve interfaces

export function Chassis(props: {
  drive: RobotDrive;
  config: SharedConfig;
  geom: Geometry;
}): JSX.Element {
  return (
    <g data-layer="base">
      <rect
        x={props.geom.bodyX}
        y={props.geom.bodyY}
        width={props.config.bodyWidth}
        height={props.config.bodyHeight}
        rx={props.config.bodyRadius}
        ry={props.config.bodyRadius}
        fill={BODY_FILL}
        stroke={BUMPER_STROKE}
        stroke-width={props.config.bumperWidth}
      />
      <Show
        when={props.drive.kind === "swerve" ? props.drive : null}
        fallback={<FixedWheels config={props.config} geom={props.geom} />}
      >
        {(swerve) => (
          <SwerveModules
            drive={swerve()}
            config={props.config}
            geom={props.geom}
          />
        )}
      </Show>
    </g>
  );
}

function FixedWheels(props: {
  config: SharedConfig;
  geom: Geometry;
}): JSX.Element {
  const positions = createMemo(() => {
    const { bodyX, bodyY } = props.geom;
    const { bodyWidth, bodyHeight, wheelWidth, wheelHeight, wheelInset } =
      props.config;
    return [
      { x: bodyX + wheelInset, y: bodyY + wheelInset },
      { x: bodyX + bodyWidth - wheelInset - wheelWidth, y: bodyY + wheelInset },
      {
        x: bodyX + wheelInset,
        y: bodyY + bodyHeight - wheelInset - wheelHeight,
      },
      {
        x: bodyX + bodyWidth - wheelInset - wheelWidth,
        y: bodyY + bodyHeight - wheelInset - wheelHeight,
      },
    ];
  });

  return (
    <g data-layer="wheels-fixed">
      <For each={positions()}>
        {(pos) => (
          <rect
            x={pos.x}
            y={pos.y}
            width={props.config.wheelWidth}
            height={props.config.wheelHeight}
            rx={props.config.wheelCornerRadius}
            ry={props.config.wheelCornerRadius}
            fill={WHEEL_FILL}
          />
        )}
      </For>
    </g>
  );
}

function SwerveModules(props: {
  drive: Extract<RobotDrive, { kind: "swerve" }>;
  config: SharedConfig;
  geom: Geometry;
}): JSX.Element {
  const slots = createMemo(() => {
    const { bodyX, bodyY } = props.geom;
    const { bodyWidth, bodyHeight, swerveWheelInset } = props.config;
    return [
      {
        key: "topLeft" as const,
        cx: bodyX + swerveWheelInset,
        cy: bodyY + swerveWheelInset,
      },
      {
        key: "topRight" as const,
        cx: bodyX + bodyWidth - swerveWheelInset,
        cy: bodyY + swerveWheelInset,
      },
      {
        key: "bottomLeft" as const,
        cx: bodyX + swerveWheelInset,
        cy: bodyY + bodyHeight - swerveWheelInset,
      },
      {
        key: "bottomRight" as const,
        cx: bodyX + bodyWidth - swerveWheelInset,
        cy: bodyY + bodyHeight - swerveWheelInset,
      },
    ];
  });

  return (
    <g data-layer="wheels-swerve">
      <For each={slots()}>
        {(slot) => {
          const angle = () => props.drive[slot.key];
          return (
            <rect
              x={-props.config.wheelWidth / 2}
              y={-props.config.wheelHeight / 2}
              width={props.config.wheelWidth}
              height={props.config.wheelHeight}
              rx={props.config.wheelCornerRadius}
              ry={props.config.wheelCornerRadius}
              fill={WHEEL_FILL}
              transform={`translate(${slot.cx} ${slot.cy}) rotate(${angle()})`}
            />
          );
        }}
      </For>
    </g>
  );
}
