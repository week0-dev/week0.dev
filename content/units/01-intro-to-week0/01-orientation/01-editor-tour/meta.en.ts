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
  recording: "46fb8d14ec5b4ccb2abd705f681ef132f19c6cd69d272e670fbf857e669beea4",
  starter: "markdown-intro",
  snippets: [header, emphasis, bulletedList, link, codeBlock],
});
