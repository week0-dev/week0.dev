import {
  header,
  emphasis,
  bulletedList,
  link,
  codeBlock,
} from "../../../../snippets/markdown";
import { defineLesson } from "@week0/metadata/define";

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
  recording: "4f8fa90d9f2752d779808be65a7f662537032dd00a872d612fd2b3655035a64c",
  starter: "markdown-intro",
  snippets: [header, emphasis, bulletedList, link, codeBlock],
});
