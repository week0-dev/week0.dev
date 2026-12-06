import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { StartLearningModal } from "./StartLearningModal";

const meta = {
  title: "Components/StartLearningModal",
  component: StartLearningModal,
  parameters: { layout: "centered" },
} satisfies Meta<typeof StartLearningModal>;

export default meta;
type Story = StoryObj<typeof meta>;

const WRAPPER_CLASS =
  "min-w-[640px] max-w-[960px] rounded-lg border border-background-offset bg-background";

/** All three columns populated — the "user has worked around" case. */
export const AllColumnsPopulated: Story = {
  render: () => (
    <div class={WRAPPER_CLASS}>
      <StartLearningModal
        title="Where would you like to start?"
        columns={[
          {
            heading: "Review",
            options: [{ label: "Start from the beginning", href: "#" }],
          },
          {
            heading: "Fill in gaps",
            options: [
              {
                label: "Start from the first incomplete lesson: For Loops",
                href: "#",
              },
              {
                label:
                  "Start from the first incomplete essential lesson: Strings",
                href: "#",
              },
            ],
          },
          {
            heading: "Continue",
            options: [
              {
                label:
                  "Continue your most recent lesson: Basics Mini Project",
                href: "#",
              },
              {
                label:
                  "Start the next lesson after your most recent: Primitives",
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
            options: [{ label: "Start from the beginning", href: "#" }],
          },
          {
            heading: "Fill in gaps",
            options: [
              {
                label: "Start from the first incomplete lesson: Variables",
                href: "#",
              },
            ],
          },
          {
            heading: "Continue",
            options: [
              {
                label: "Continue your most recent lesson: Variables",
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
            options: [{ label: "Start from the beginning", href: "#" }],
          },
          { heading: "Fill in gaps", options: [] },
          { heading: "Continue", options: [] },
        ]}
      />
    </div>
  ),
};
