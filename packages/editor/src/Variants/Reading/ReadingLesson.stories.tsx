import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { Callout } from "@week0/markdown/mdx";
import { LoremIpsum } from "@week0/ui";
import { ReadingLesson } from "./ReadingLesson";

function Body() {
  return (
    <>
      <LoremIpsum paragraphs={2} />
      <Callout kind="opinion">
        Testing by hand first teaches you what a good test even looks like.
      </Callout>
      <LoremIpsum paragraphs={1} />
    </>
  );
}

const meta = {
  component: ReadingLesson,
} satisfies Meta<typeof ReadingLesson>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Middle: Story = {
  args: {
    title: "An introduction to the editor",
    Body,
    markdownUrl: "data:text/plain,Sample%20markdown%20body",
    prev: {
      href: "#prev",
      title: "Orientation",
      importance: "essential",
      essential: true,
      completed: false,
    },
    next: {
      href: "#next",
      title: "Why Java",
      importance: "essential",
      essential: true,
      completed: false,
    },
  },
};

export const FirstLesson: Story = {
  args: {
    title: "An introduction to the editor",
    Body,
    markdownUrl: "data:text/plain,Sample%20markdown%20body",
    next: {
      href: "#next",
      title: "Why Java",
      importance: "essential",
      essential: true,
      completed: false,
    },
  },
};

export const LastLesson: Story = {
  args: {
    title: "Capstone: finish your adventure",
    Body,
    markdownUrl: "data:text/plain,Sample%20markdown%20body",
    prev: {
      href: "#prev",
      title: "Parsing commands",
      importance: "essential",
      essential: true,
      completed: false,
    },
  },
};
