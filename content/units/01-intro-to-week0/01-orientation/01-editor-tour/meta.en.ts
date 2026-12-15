import {
  header,
  emphasis,
  bulletedList,
  link,
  codeBlock,
} from "../../../../snippets/markdown";
import { defineLesson } from "../../../../lib/define";

export const meta = defineLesson({
  id: "editor-tour",
  title: "Introduction to the editor + markdown",
  kind: "code",
  estMinutes: 8,
  difficulty: 1,
  importance: "essential",
  conceptSummary:
    "Introduces the in-browser editor and the course's importance tags \
    (essential, useful, niche). Teaches editor tools, text editing \
    notes on typing speed, .",
  recording: "91c4b6434fa234650a83d6f9cf11514dbae8530b2af9146dc1dda627638fa84f",
  starter: "markdown-intro",
  snippets: [header, emphasis, bulletedList, link, codeBlock],
});
