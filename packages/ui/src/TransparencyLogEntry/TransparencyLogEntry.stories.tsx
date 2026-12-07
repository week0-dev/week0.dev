import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { TransparencyLogEntry } from "./TransparencyLogEntry";

const meta = {
  title: "Components/TransparencyLogEntry",
  component: TransparencyLogEntry,
} satisfies Meta<typeof TransparencyLogEntry>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Single: Story = {
  render: () => (
    <ul>
      <TransparencyLogEntry date="2026-12-01" title="Extracted packages/ui">
        Moved the headless components from <code>web/src/components</code> into
        the <code>@week0/ui</code> workspace package so both <code>web/</code>{" "}
        and <code>content/</code> can import the same primitives.
      </TransparencyLogEntry>
    </ul>
  ),
};

export const Multiple: Story = {
  render: () => (
    <ul class="space-y-4">
      <TransparencyLogEntry date="2026-12-01" title="Entry B">
        Newer entries sit on top.
      </TransparencyLogEntry>
      <TransparencyLogEntry date="2026-11-30" title="Entry A">
        Older entries fall below.
      </TransparencyLogEntry>
    </ul>
  ),
};
