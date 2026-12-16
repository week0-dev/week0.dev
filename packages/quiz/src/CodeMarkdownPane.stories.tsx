import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { createJSXDecorator } from "storybook-solidjs-vite";
import type { CodeMarkdownQuestion } from "@week0/metadata/types";
import { CodeMarkdownPane } from "./CodeMarkdownPane";
import { QuizProvider } from "./quiz-store";

const QUESTION: CodeMarkdownQuestion = {
  id: "md-reflection",
  kind: "code-markdown",
  prompt: (
    <>
      In 2–3 sentences, explain in your own words why Java chose to make strings
      immutable. The system will echo your character count back as feedback.
    </>
  ),
  test: (content) => `You wrote ${content.length} characters.`,
};

const meta = {
  component: CodeMarkdownPane,
  tags: ["!autodocs"],
  decorators: [
    createJSXDecorator((Story) => (
      <div style={{ "max-width": "720px" }}>
        <QuizProvider quizId="code-md-stories" questions={[]}>
          <Story />
        </QuizProvider>
      </div>
    )),
  ],
} satisfies Meta<typeof CodeMarkdownPane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { question: QUESTION },
};
