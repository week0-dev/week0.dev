import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { StartLearningModal } from "./StartLearningModal";
import { LessonLink } from "../LessonLink/LessonLink";

const meta = {
  title: "Components/StartLearningModal",
  component: StartLearningModal,
  parameters: { layout: "centered" },
} satisfies Meta<typeof StartLearningModal>;

export default meta;
type Story = StoryObj<typeof meta>;

const WRAPPER_CLASS =
  "min-w-[840px] max-w-[1100px] min-h-[420px] rounded-lg border border-background-offset bg-background";

function labeled(
  prefix: string,
  lesson: {
    unit: string;
    chapter: string;
    title: string;
  },
) {
  return (
    <span class="flex flex-col gap-2">
      <span class="text-sm text-foreground-muted">{prefix}</span>
      <LessonLink
        href="#"
        unitTitle={lesson.unit}
        chapterTitle={lesson.chapter}
        lessonTitle={lesson.title}
      />
    </span>
  );
}

/** All three columns populated — the "user has worked around" case. */
export const AllColumnsPopulated: Story = {
  render: () => (
    <div class={WRAPPER_CLASS}>
      <StartLearningModal
        title="Where would you like to start?"
        columns={[
          {
            heading: "Review",
            options: [
              {
                label: labeled("Start from the beginning", {
                  unit: "Intro to week0",
                  chapter: "Orientation",
                  title: "Editor tour",
                }),
                href: "#",
              },
            ],
          },
          {
            heading: "Fill in gaps",
            options: [
              {
                label: labeled("Start from the first incomplete lesson", {
                  unit: "Intro to Java",
                  chapter: "Control flow",
                  title: "For loops",
                }),
                href: "#",
              },
              {
                label: labeled(
                  "Start from the first incomplete essential lesson",
                  {
                    unit: "Intro to Java",
                    chapter: "Data",
                    title: "Strings",
                  },
                ),
                href: "#",
              },
            ],
          },
          {
            heading: "Continue",
            options: [
              {
                label: labeled("Continue your most recent lesson", {
                  unit: "Intro to Java",
                  chapter: "Projects",
                  title: "Basics mini project",
                }),
                href: "#",
              },
              {
                label: labeled("Start the next lesson after your most recent", {
                  unit: "Intro to Java",
                  chapter: "Data",
                  title: "Primitives",
                }),
                href: "#",
              },
            ],
          },
        ]}
      />
    </div>
  ),
};

/** First incomplete already is essential, so the dedupe'd essential row is
 * hidden — only one option under Fill in gaps. */
export const EssentialDeduped: Story = {
  render: () => (
    <div class={WRAPPER_CLASS}>
      <StartLearningModal
        title="Where would you like to start?"
        columns={[
          {
            heading: "Review",
            options: [
              {
                label: labeled("Start from the beginning", {
                  unit: "Intro to week0",
                  chapter: "Orientation",
                  title: "Editor tour",
                }),
                href: "#",
              },
            ],
          },
          {
            heading: "Fill in gaps",
            options: [
              {
                label: labeled("Start from the first incomplete lesson", {
                  unit: "Intro to Java",
                  chapter: "Data",
                  title: "Variables",
                }),
                href: "#",
              },
            ],
          },
          {
            heading: "Continue",
            options: [
              {
                label: labeled("Continue your most recent lesson", {
                  unit: "Intro to Java",
                  chapter: "Data",
                  title: "Variables",
                }),
                href: "#",
              },
            ],
          },
        ]}
      />
    </div>
  ),
};

/** User has completed every lesson — only "Review" is actionable. */
export const EverythingComplete: Story = {
  render: () => (
    <div class={WRAPPER_CLASS}>
      <StartLearningModal
        title="Where would you like to start?"
        columns={[
          {
            heading: "Review",
            options: [
              {
                label: labeled("Start from the beginning", {
                  unit: "Intro to week0",
                  chapter: "Orientation",
                  title: "Editor tour",
                }),
                href: "#",
              },
            ],
          },
          { heading: "Fill in gaps", options: [] },
          { heading: "Continue", options: [] },
        ]}
      />
    </div>
  ),
};
