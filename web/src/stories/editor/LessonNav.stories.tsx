import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { LessonNav } from "@learnrobotics/editor";

const meta = {
  component: LessonNav,
} satisfies Meta<typeof LessonNav>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Both: Story = {
  args: {
    prev: { href: "#prev", title: "Why Java", essential: true },
    next: {
      href: "#next",
      title: "History of Java and why it exists",
      essential: true,
    },
  },
};

export const OnlyNext: Story = {
  args: {
    next: { href: "#next", title: "Why Java", essential: true },
  },
};

export const OnlyPrev: Story = {
  args: {
    prev: { href: "#prev", title: "Parsing commands", essential: true },
  },
};

export const WithSkipToEssential: Story = {
  args: {
    prev: { href: "#prev", title: "Why Java", essential: true },
    next: {
      href: "#next",
      title: "History of Java and why it exists",
      essential: false,
    },
    skip: {
      href: "#skip",
      title: "Variables and types",
      essential: true,
    },
  },
};

export const SkipHiddenWhenNextIsEssential: Story = {
  args: {
    prev: { href: "#prev", title: "Why Java", essential: true },
    next: { href: "#next", title: "Variables and types", essential: true },
    skip: {
      href: "#skip",
      title: "Classes and objects",
      essential: true,
    },
  },
};
