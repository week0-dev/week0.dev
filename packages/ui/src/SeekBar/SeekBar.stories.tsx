import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { createSignal } from "solid-js";
import { SeekBar, type SeekBarEvent } from "@week0/ui";

const meta = {
  component: SeekBar,
  argTypes: {
    valueMs: { control: { type: "number", min: 0, step: 100 } },
    maxMs: { control: { type: "number", min: 0, step: 100 } },
    bufferedMs: { control: { type: "number", min: 0, step: 100 } },
    disabled: { control: "boolean" },
  },
  decorators: [
    (Story) => (
      <div style={{ width: "640px", padding: "24px" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SeekBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    valueMs: 15_000,
    maxMs: 60_000,
    ariaLabel: "Seek replay",
  },
};

const sampleEvents: SeekBarEvent[] = [
  { timeMs: 3000, kind: "run", label: "Run #1" },
  { timeMs: 12_000, kind: "highlight", label: "Highlight line 5" },
  { timeMs: 22_000, kind: "marker", label: "Section 2" },
  { timeMs: 35_000, kind: "auto-pause", label: "Try it yourself" },
  { timeMs: 48_000, kind: "marker", label: "Wrap-up" },
];

export const WithEvents: Story = {
  args: {
    valueMs: 20_000,
    maxMs: 60_000,
    events: sampleEvents,
    ariaLabel: "Seek replay",
  },
};

export const WithBuffered: Story = {
  args: {
    valueMs: 5_000,
    maxMs: 60_000,
    bufferedMs: 18_000,
    events: sampleEvents,
  },
};

export const Disabled: Story = {
  args: {
    valueMs: 15_000,
    maxMs: 60_000,
    disabled: true,
    events: sampleEvents,
  },
};

export const Interactive: Story = {
  render: () => {
    const [value, setValue] = createSignal(10_000);
    return (
      <div style={{ display: "flex", "flex-direction": "column", gap: "12px" }}>
        <SeekBar
          valueMs={value()}
          maxMs={60_000}
          events={sampleEvents}
          onInput={setValue}
          ariaLabel="Interactive seek"
        />
        <div style={{ "font-family": "monospace", "font-size": "12px" }}>
          valueMs: {value()}
        </div>
      </div>
    );
  },
};
