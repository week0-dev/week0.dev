import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { PracticeField } from "./PracticeField";

const meta = {
  component: PracticeField,
} satisfies Meta<typeof PracticeField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { class: "w-96" },
};
