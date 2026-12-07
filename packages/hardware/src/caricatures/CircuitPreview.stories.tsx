import { createSignal } from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import {
  CircuitPreview,
  computeContentBounds,
  type Camera,
} from "./CircuitPreview.jsx";
import { CHROME } from "./palette.js";
import { DEVICES } from "../registry.js";
import { basicDrivetrain } from "../fixtures.js";
import { createCircuit } from "../circuit.js";

const meta = {
  title: "Hardware/CircuitPreview",
  component: CircuitPreview,
  parameters: { layout: "fullscreen" },
  render: (args) => {
    const [camera, setCamera] = createSignal<Camera>(
      computeContentBounds(args.circuit, args.registry),
    );
    return (
      <div
        style={{ width: "100vw", height: "100vh", background: CHROME.surface }}
      >
        <CircuitPreview
          {...args}
          camera={camera()}
          onCameraChange={setCamera}
        />
      </div>
    );
  },
} satisfies Meta<typeof CircuitPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {
    circuit: createCircuit(),
    registry: DEVICES,
  },
};

export const BasicDrivetrain: Story = {
  args: {
    circuit: basicDrivetrain(),
    registry: DEVICES,
  },
};
