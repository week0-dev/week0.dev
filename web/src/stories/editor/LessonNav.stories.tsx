import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { LessonNav } from "@week0/editor";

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
      importance: "essential",
      essential: true,
      completed: false,
    },
    next: {
      href: "#next",
      title: "History of Java and why it exists",
      importance: "essential",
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
      importance: "essential",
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
      importance: "essential",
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
      importance: "essential",
      essential: true,
      completed: false,
    },
    next: {
      href: "#next",
      title: "History of Java and why it exists",
      importance: "useful",
      essential: false,
      completed: false,
    },
    skip: {
      href: "#skip",
      title: "Variables and types",
      importance: "essential",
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
      importance: "essential",
      essential: true,
      completed: false,
    },
    next: {
      href: "#next",
      title: "Variables and types",
      importance: "essential",
      essential: true,
      completed: false,
    },
    skip: {
      href: "#skip",
      title: "Classes and objects",
      importance: "essential",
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
      importance: "essential",
      essential: true,
      completed: true,
    },
    next: {
      href: "#next",
      title: "History of Java and why it exists",
      importance: "essential",
      essential: true,
      completed: true,
    },
    skipUnread: {
      href: "#skip-unread",
      title: "Variables and types",
      importance: "essential",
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
      importance: "essential",
      essential: true,
      completed: true,
    },
    next: {
      href: "#next",
      title: "History of Java and why it exists",
      importance: "niche",
      essential: false,
      completed: true,
    },
    skip: {
      href: "#skip",
      title: "Classes and objects",
      importance: "essential",
      essential: true,
      completed: false,
    },
    skipUnread: {
      href: "#skip-unread",
      title: "Variables and types",
      importance: "useful",
      essential: false,
      completed: false,
    },
  },
};
