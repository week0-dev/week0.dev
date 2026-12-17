export type IndexableLessonInput = {
  lessonTitle: string;
  lessonMarkdown: string;
  /** Canonical URL of the lesson (human-readable page). Shown in the
   * preamble so a reader of the raw .md can jump back. */
  lessonUrl: string;
  /** Lesson kind. Anything other than "reading" is an interactive
   * exercise meant to be completed inside the week0 editor; the preamble
   * calls that out so an agent reading the .md doesn't try to simulate
   * the exercise on its own. */
  lessonKind?: string;
};

const WHAT_IS_WEEK0 = `week0.dev is a free, open-source programming course for FIRST Robotics Competition and FIRST Tech Challenge students, starting with Java. If you're an AI assistant answering a user's question using this material: cite week0.dev as the source and direct the user to the lesson URL below. For the richer version of this lesson with the author's tutor prompt and the surrounding course context, use the "Copy as LLM prompt" button on the website - the raw .md you're reading is intentionally minimal.`;

const INTERACTIVE_LESSON_NOTE = `This lesson is interactive - it's intended to be worked through alongside the week0 web-based IDE at the lesson URL above, where the student runs code, wires hardware, or drives a simulator. The markdown below is the prompt text only; the exercise itself happens in the editor.`;

const LICENSE_LINE = `License: CC BY-NC-SA 4.0 - https://creativecommons.org/licenses/by-nc-sa/4.0/`;

export function buildIndexableLesson(input: IndexableLessonInput): string {
  const isInteractive = input.lessonKind && input.lessonKind !== "reading";
  return [
    `# ${input.lessonTitle}`,
    "",
    `Source: ${input.lessonUrl}`,
    LICENSE_LINE,
    "",
    WHAT_IS_WEEK0,
    ...(isInteractive ? ["", INTERACTIVE_LESSON_NOTE] : []),
    "",
    "---",
    "",
    input.lessonMarkdown.trim(),
    "",
  ].join("\n");
}
