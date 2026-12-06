import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { LessonNav } from "@learnrobotics/editor";

const meta = {
  component: LessonNav,
} satisfies Meta<typeof LessonNav>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Both: Story = {
  args: {
    prev: {
      href: "#prev",
      title: "Why Java",
      essential: true,
      completed: false,
    },
    next: {
      href: "#next",
      title: "History of Java and why it exists",
      essential: true,
      completed: false,
    },
  },
};

export const OnlyNext: Story = {
  args: {
    next: {
      href: "#next",
      title: "Why Java",
      essential: true,
      completed: false,
    },
  },
};

export const OnlyPrev: Story = {
  args: {
    prev: {
      href: "#prev",
      title: "Parsing commands",
      essential: true,
      completed: false,
    },
  },
};

export const WithSkipToEssential: Story = {
  args: {
    prev: {
      href: "#prev",
      title: "Why Java",
      essential: true,
      completed: false,
    },
    next: {
      href: "#next",
      title: "History of Java and why it exists",
      essential: false,
      completed: false,
    },
    skip: {
      href: "#skip",
      title: "Variables and types",
      essential: true,
      completed: false,
    },
  },
};

export const SkipHiddenWhenNextIsEssential: Story = {
  args: {
    prev: {
      href: "#prev",
      title: "Why Java",
      essential: true,
      completed: false,
    },
    next: {
      href: "#next",
      title: "Variables and types",
      essential: true,
      completed: false,
    },
    skip: {
      href: "#skip",
      title: "Classes and objects",
      essential: true,
      completed: false,
    },
  },
};

export const WithSkipToUnread: Story = {
  args: {
    prev: {
      href: "#prev",
      title: "Why Java",
      essential: true,
      completed: true,
    },
    next: {
      href: "#next",
      title: "History of Java and why it exists",
      essential: true,
      completed: true,
    },
    skipUnread: {
      href: "#skip-unread",
      title: "Variables and types",
      essential: true,
      completed: false,
    },
  },
};

export const BothSkips: Story = {
  args: {
    prev: {
      href: "#prev",
      title: "Why Java",
      essential: true,
      completed: true,
    },
    next: {
      href: "#next",
      title: "History of Java and why it exists",
      essential: false,
      completed: true,
    },
    skip: {
      href: "#skip",
      title: "Classes and objects",
      essential: true,
      completed: false,
    },
    skipUnread: {
      href: "#skip-unread",
      title: "Variables and types",
      essential: false,
      completed: false,
    },
  },
};
