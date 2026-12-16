import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { createJSXDecorator } from "storybook-solidjs-vite";
import type { MultipleChoiceQuestion } from "@week0/metadata/types";
import { MultipleChoicePane } from "./MultipleChoicePane";
import { QuizProvider } from "./quiz-store";

const BASE_QUESTION: MultipleChoiceQuestion = {
  id: "mc-demo",
  kind: "multiple-choice",
  prompt: <>What does Java's integer division of 7 / 2 evaluate to?</>,
  choices: [<>3.5</>, <>3</>, <>4</>, <>Error — division is a floating op</>],
  answer: 1,
};

const WITH_HINT: MultipleChoiceQuestion = {
  ...BASE_QUESTION,
  id: "mc-demo-hint",
  hint: (
    <>
      Integer operands make the operator <em>truncate</em> toward zero. Cast one
      side to a double to get a decimal result.
    </>
  ),
};

const meta = {
  component: MultipleChoicePane,
  tags: ["!autodocs"],
  decorators: [
    createJSXDecorator((Story) => (
      <div style={{ "max-width": "640px" }}>
        <QuizProvider quizId="mc-stories" questions={[]}>
          <Story />
        </QuizProvider>
      </div>
    )),
  ],
} satisfies Meta<typeof MultipleChoicePane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { question: BASE_QUESTION },
};

export const WithHint: Story = {
  args: { question: WITH_HINT },
};
