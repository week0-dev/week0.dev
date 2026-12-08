import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { ALU74181 } from "./component";

const meta: Meta = {
  title: "Hardware/ALU74181",
  render: () => null,
};

export default meta;

type Story = StoryObj;

export const InContainer: Story = {
  render: () => (
    <div
      style={{
        height: "600px",
        width: "100%",
        display: "flex",
        border: "1px solid rgba(128,128,128,0.3)",
      }}
    >
      <ALU74181 />
    </div>
  ),
};

export const Narrow: Story = {
  render: () => (
    <div
      style={{
        height: "800px",
        width: "480px",
        display: "flex",
        border: "1px solid rgba(128,128,128,0.3)",
      }}
    >
      <ALU74181 />
    </div>
  ),
};

export const InReadingFlow: Story = {
  render: () => (
    <div
      style={{
        "max-width": "900px",
        margin: "0 auto",
        padding: "24px",
        display: "flex",
        "flex-direction": "column",
        gap: "16px",
        "font-family": "system-ui, sans-serif",
      }}
    >
      <h2>The 74181 ALU</h2>
      <p style={{ "line-height": "1.6" }}>
        The 74181 is a 4-bit arithmetic logic unit from 1970 — a few hundred
        logic gates on one chip that can add, subtract, compare, and do all 16
        bitwise operations. Below is its full schematic, with a small
        walkthrough panel on the side.
      </p>
      <div style={{ height: "560px", display: "flex" }}>
        <ALU74181 />
      </div>
      <p style={{ "line-height": "1.6" }}>
        You can toggle any input pin directly on the schematic — but the Simple
        tab is the friendlier place to start.
      </p>
    </div>
  ),
};
