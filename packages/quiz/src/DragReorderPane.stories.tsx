import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { createJSXDecorator } from "storybook-solidjs-vite";
import type { DragReorderQuestion } from "@week0/metadata/types";
import { DragReorderPane } from "./DragReorderPane";
import { QuizProvider } from "./quiz-store";

const LIFECYCLE: DragReorderQuestion = {
  id: "lifecycle",
  kind: "drag-to-reorder",
  prompt: <>Put the FRC robot lifecycle phases in the order they run.</>,
  items: [
    <>robotInit()</>,
    <>disabledInit()</>,
    <>autonomousInit()</>,
    <>teleopInit()</>,
  ],
};

const WITH_HINT: DragReorderQuestion = {
  ...LIFECYCLE,
  id: "lifecycle-hint",
  hint: <>Robot code boots once, then alternates between disabled phases.</>,
};

const meta = {
  component: DragReorderPane,
  tags: ["!autodocs"],
  decorators: [
    createJSXDecorator((Story) => (
      <div style={{ "max-width": "640px" }}>
        <QuizProvider quizId="drag-stories" questions={[]}>
          <Story />
        </QuizProvider>
      </div>
    )),
  ],
} satisfies Meta<typeof DragReorderPane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { question: LIFECYCLE },
};

export const WithHint: Story = {
  args: { question: WITH_HINT },
};
