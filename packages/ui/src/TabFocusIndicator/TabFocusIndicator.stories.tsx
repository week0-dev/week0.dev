import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { TabFocusIndicator } from "./TabFocusIndicator";

const meta = {
  title: "Components/TabFocusIndicator",
  component: TabFocusIndicator,
} satisfies Meta<typeof TabFocusIndicator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Enabled: Story = {
  args: { enabled: true },
};

export const Disabled: Story = {
  args: { enabled: false },
};
