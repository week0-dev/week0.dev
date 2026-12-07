import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { NavCard } from "./NavCard";

const meta = {
  title: "Components/NavCard",
  component: NavCard,
} satisfies Meta<typeof NavCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Previous: Story = {
  args: {
    href: "#prev",
    label: "Previous",
    title: "Why Java",
    importance: "essential",
    direction: "prev",
    rel: "prev",
  },
};

export const Next: Story = {
  args: {
    href: "#next",
    label: "Next",
    title: "History of Java and why it exists",
    importance: "essential",
    direction: "next",
    rel: "next",
  },
};

export const SkipToUnread: Story = {
  args: {
    href: "#skip",
    label: "Skip to unread",
    title: "Variables and types",
    importance: "useful",
    direction: "next",
  },
};

export const NicheTarget: Story = {
  args: {
    href: "#next",
    label: "Next",
    title: "A deep dive on rarely-used operator overloads",
    importance: "niche",
    direction: "next",
    rel: "next",
  },
};

export const LongTitleWraps: Story = {
  args: {
    href: "#next",
    label: "Next",
    title:
      "Understanding the lifecycle of a FRC command: scheduling, execution, interruption, and the interplay between requirements and default commands",
    importance: "essential",
    direction: "next",
    rel: "next",
  },
};
