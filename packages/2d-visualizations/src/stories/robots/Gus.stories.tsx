import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { Gus } from "../../robots/Gus";
import { pusherVariants } from "../../robots/gus-variants";
import {
  driveVariants,
  faceVariants,
  mouthVariants,
} from "../../variants";

const meta = {
  title: "2D Visualizations/Robots/Gus",
  component: Gus,
  parameters: { layout: "centered" },
  decorators: [
    (Story: () => any) => (
      <div style={{ width: "240px", height: "240px" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Gus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    drive: driveVariants.fixed,
    face: faceVariants.satisfied,
    mouth: mouthVariants.smile,
    pusher: pusherVariants.pusher,
  },
};

export const PusherOff: Story = {
  args: {
    drive: driveVariants.fixed,
    face: faceVariants.satisfied,
    mouth: mouthVariants.smile,
    pusher: pusherVariants.none,
  },
};

export const SwerveAll45: Story = {
  args: {
    drive: driveVariants.swerveAll45,
    face: faceVariants.satisfied,
    mouth: mouthVariants.smile,
    pusher: pusherVariants.pusher,
  },
};

export const Asleep: Story = {
  args: {
    drive: driveVariants.fixed,
    face: faceVariants.asleep,
    mouth: mouthVariants.none,
    pusher: pusherVariants.none,
    effects: ["sleeping"],
  },
};

export const Playground: Story = {
  args: {
    drive: driveVariants.fixed,
    face: faceVariants.satisfied,
    mouth: mouthVariants.smile,
    pusher: pusherVariants.pusher,
  },
  argTypes: {
    drive: { control: "object" },
    face: { control: "object" },
    mouth: { control: "object" },
    pusher: { control: "object" },
    effects: { control: "object" },
    config: { control: "object" },
  },
};
