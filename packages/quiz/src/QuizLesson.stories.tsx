import type { Meta, StoryObj } from "storybook-solidjs-vite";
import type { QuizQuestion } from "@week0/metadata/types";
import { QuizLesson } from "./QuizVariant";

const QUESTIONS: readonly QuizQuestion[] = [
  {
    id: "integer-division",
    kind: "multiple-choice",
    prompt: <>What does Java's integer division of 7 / 2 evaluate to?</>,
    choices: [<>3.5</>, <>3</>, <>4</>, <>Error — division is a floating op</>],
    answer: 1,
    hint: (
      <>
        Integer operands make the operator <em>truncate</em> toward zero. Cast
        one side to a double to get a decimal result.
      </>
    ),
  },
  {
    id: "lifecycle-order",
    kind: "drag-to-reorder",
    prompt: <>Put the FRC robot lifecycle phases in the order they run.</>,
    items: [
      <>robotInit()</>,
      <>disabledInit()</>,
      <>autonomousInit()</>,
      <>teleopInit()</>,
    ],
    hint: <>Robot code boots once, then alternates between disabled phases.</>,
  },
  {
    id: "immutable-strings",
    kind: "multiple-choice",
    prompt: <>Which of these is true about Java strings?</>,
    choices: [
      <>They're mutable, like C strings.</>,
      <>They're immutable; concat returns a new string.</>,
      <>They're primitive values.</>,
      <>They're garbage-collected per-character.</>,
    ],
    answer: 1,
  },
];

const meta = {
  component: QuizLesson,
  tags: ["!autodocs"],
} satisfies Meta<typeof QuizLesson>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    quizId: "demo-quiz",
    title: "Lesson checkpoint",
    questions: QUESTIONS,
    next: {
      href: "#next",
      title: "Variables and types",
      importance: "essential",
      essential: true,
      completed: false,
    },
    prev: {
      href: "#prev",
      title: "Why Java",
      importance: "essential",
      essential: true,
      completed: false,
    },
  },
};

export const Empty: Story = {
  args: {
    quizId: "empty-quiz",
    title: "Still drafting",
    questions: [],
  },
};

export const AllMastered: Story = {
  args: {
    quizId: "mastered-quiz",
    title: "Lesson checkpoint",
    questions: QUESTIONS,
    mastered: new Set(QUESTIONS.map((q) => q.id)),
  },
};
