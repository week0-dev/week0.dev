import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { CourseDetail } from "./CourseDetail";
import type { IndexedChapter, IndexedLesson, IndexedUnit } from "~/lib/content";
import { getContentIndex } from "~/lib/content";
import { baseLocale } from "~/paraglide/runtime";

const contentIndex = getContentIndex(baseLocale);

const meta = {
  component: CourseDetail,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof CourseDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

const lesson = (overrides: Partial<IndexedLesson> = {}): IndexedLesson =>
  ({
    id: crypto.randomUUID(),
    order: 1,
    slug: "sample",
    title: "A sample lesson",
    kind: "reading",
    estMinutes: 8,
    difficulty: 1,
    importance: "essential",
    ...overrides,
  }) as IndexedLesson;

const chapter = (overrides: Partial<IndexedChapter> = {}): IndexedChapter => ({
  id: crypto.randomUUID(),
  order: 1,
  slug: "sample",
  title: "Sample chapter",
  description: "What this chapter covers.",
  lessons: [
    lesson({ title: "First lesson", importance: "essential" }),
    lesson({ title: "Second lesson", kind: "code", importance: "useful" }),
    lesson({ title: "Third lesson", kind: "quiz", importance: "niche" }),
  ],
  ...overrides,
});

const unit = (overrides: Partial<IndexedUnit> = {}): IndexedUnit => ({
  id: crypto.randomUUID(),
  order: 2,
  slug: "sample",
  title: "Introduction to Java programming",
  textDescription:
    "Learn the fundamentals of Java by writing code and running it.",
  locales: ["en"],
  Blurb: () => (
    <p>Learn the fundamentals of Java by writing code and running it.</p>
  ),
  chapters: [chapter({ title: "Hello Java" }), chapter({ title: "Variables" })],
  sections: [],
  totals: { lessonCount: 6, estMinutes: 48 },
  ...overrides,
});

export const WithoutPreview: Story = {
  args: { unit: unit() },
};

export const InProgress: Story = {
  args: {
    unit: unit({
      chapters: [
        chapter({
          lessons: [
            lesson({ title: "Hello World", status: "done" }),
            lesson({ title: "Variables", status: "done" }),
            lesson({ title: "Loops", status: "in-progress" }),
            lesson({ title: "If statements", status: "todo" }),
          ],
        }),
      ],
    }),
  },
};

export const WithPreview: Story = {
  args: {
    unit: unit({
      Preview: () => (
        <>
          <p>
            In this course you'll build a small robot brain in Java, one
            instruction at a time.
          </p>
          <pre>
            <code>{`public class Main {
  public static void main(String[] args) {
    System.out.println("Hello, robot.");
  }
}`}</code>
          </pre>
        </>
      ),
    }),
  },
};

export const RealCourseAdvancedJava: Story = {
  args: { unit: contentIndex.units.find((c) => c.id === "advanced-java")! },
};
