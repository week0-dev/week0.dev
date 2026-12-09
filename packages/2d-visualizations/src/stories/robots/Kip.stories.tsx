import { For } from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { Kip } from "../../robots/Kip";
import { armVariants } from "../../robots/kip-variants";
import {
  driveVariants,
  faceVariants,
  gazeDirections,
  mouthVariants,
} from "../../variants";
import type { RobotFace } from "../../shared/types";

const meta = {
  title: "2D Visualizations/Robots/Kip",
  component: Kip,
  parameters: { layout: "centered" },
  decorators: [
    (Story: () => any) => (
      <div style={{ width: "240px", height: "240px" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Kip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    drive: driveVariants.fixed,
    face: faceVariants.satisfied,
    mouth: mouthVariants.smile,
    arm: armVariants.bentUpRight,
  },
};

export const SwerveAll45: Story = {
  args: {
    drive: driveVariants.swerveAll45,
    face: faceVariants.satisfied,
    mouth: mouthVariants.smile,
    arm: armVariants.bentUpRight,
  },
};

export const Asleep: Story = {
  args: {
    drive: driveVariants.fixed,
    face: faceVariants.asleep,
    mouth: mouthVariants.none,
    arm: armVariants.off,
    effects: ["sleeping"],
  },
};

export const Playground: Story = {
  args: {
    drive: driveVariants.fixed,
    face: faceVariants.satisfied,
    mouth: mouthVariants.smile,
    arm: armVariants.bentUpRight,
  },
  argTypes: {
    drive: { control: "object" },
    face: { control: "object" },
    mouth: { control: "object" },
    arm: { control: "object" },
    effects: { control: "object" },
    config: { control: "object" },
  },
};

export const ArmJointMatrix: Story = {
  args: {
    drive: driveVariants.fixed,
    face: faceVariants.satisfied,
    mouth: mouthVariants.smile,
    arm: armVariants.bentUpRight,
  },
  parameters: { layout: "padded" },
  decorators: [(Story: () => any) => <Story />],
  render: () => {
    const bases = [0, 45, 90, 135];
    const joints = [0, 45, 90, 135, 180];
    return (
      <div
        style={{
          display: "grid",
          "grid-template-columns": `100px repeat(${joints.length}, 120px)`,
          "align-items": "center",
          gap: "8px",
        }}
      >
        <div />
        <For each={joints}>
          {(j) => (
            <div
              style={{
                "text-align": "center",
                color: "var(--palette-app-foregroundMuted)",
                "font-size": "12px",
              }}
            >
              joint {j}°
            </div>
          )}
        </For>
        <For each={bases}>
          {(b) => (
            <>
              <div
                style={{
                  "text-align": "right",
                  color: "var(--palette-app-foregroundMuted)",
                  "font-size": "12px",
                }}
              >
                base {b}°
              </div>
              <For each={joints}>
                {(j) => (
                  <div style={{ width: "120px", height: "120px" }}>
                    <Kip
                      drive={driveVariants.fixed}
                      face={faceVariants.satisfied}
                      mouth={mouthVariants.smile}
                      arm={{ kind: "on", base: b, joint: j }}
                    />
                  </div>
                )}
              </For>
            </>
          )}
        </For>
      </div>
    );
  },
};

export const FaceMatrix: Story = {
  args: {
    drive: driveVariants.fixed,
    face: faceVariants.satisfied,
    mouth: mouthVariants.smile,
    arm: armVariants.off,
  },
  parameters: { layout: "padded" },
  decorators: [(Story: () => any) => <Story />],
  render: () => {
    const staticFaces: RobotFace[] = [
      { kind: "none" },
      { kind: "satisfied" },
      { kind: "asleep" },
    ];
    const gazes = [0, 90, 180, 270];
    return (
      <div style={{ display: "flex", "flex-direction": "column", gap: "24px" }}>
        <div
          style={{
            display: "grid",
            "grid-template-columns": "repeat(3, 160px)",
            gap: "16px",
          }}
        >
          <For each={staticFaces}>
            {(face) => (
              <div style={{ width: "160px", height: "160px" }}>
                <Kip
                  drive={driveVariants.fixed}
                  face={face}
                  mouth={mouthVariants.smile}
                  arm={armVariants.off}
                />
              </div>
            )}
          </For>
        </div>
        <div
          style={{
            display: "grid",
            "grid-template-columns": "repeat(4, 140px)",
            gap: "16px",
          }}
        >
          <For each={gazes}>
            {(gaze) => (
              <div style={{ width: "140px", height: "140px" }}>
                <Kip
                  drive={driveVariants.fixed}
                  face={{ kind: "looking-close", gaze }}
                  mouth={mouthVariants.none}
                  arm={armVariants.off}
                />
              </div>
            )}
          </For>
          <For each={gazes}>
            {(gaze) => (
              <div style={{ width: "140px", height: "140px" }}>
                <Kip
                  drive={driveVariants.fixed}
                  face={{ kind: "looking-far", gaze }}
                  mouth={mouthVariants.none}
                  arm={armVariants.off}
                />
              </div>
            )}
          </For>
        </div>
      </div>
    );
  },
};

export const WithSleepingEffect: Story = {
  args: {
    drive: driveVariants.swerveRotate,
    face: { kind: "looking-close", gaze: gazeDirections.right },
    mouth: mouthVariants.none,
    arm: armVariants.off,
    effects: ["sleeping"],
  },
};
