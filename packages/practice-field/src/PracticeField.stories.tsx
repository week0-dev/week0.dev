import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { PracticeField } from "./PracticeField";
import { applyEvent } from "./events";
import { emptySnapshot } from "./types";

const meta = {
  component: PracticeField,
} satisfies Meta<typeof PracticeField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { class: "w-96" },
};

// Two robots dropped onto the field and then stepped forward once.
// Mirrors the event sequence Java would produce via
// `spawn_robot(0, 1, 1)` → `spawn_robot(1, 3, 3)` → `move_robot_forward(0)`,
// so this is the storybook-visible version of the real pipeline.
const seeded = [
  { kind: "robot-spawned", id: 0, type: "pusher", x: 1, y: 1 },
  { kind: "robot-spawned", id: 1, type: "arm", x: 3, y: 3 },
  { kind: "robot-moved", id: 0, x: 2, y: 1, heading: 0 },
] as const;

export const WithRobots: Story = {
  args: {
    class: "w-96",
    snapshot: seeded.reduce(
      (snap, ev) => applyEvent(snap, ev),
      emptySnapshot(),
    ),
  },
};
