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
    "Introduces the in-browser editor and the course's importance tags (essential, useful, niche), and frames every programmer as self-taught with blind spots to fill in over time.",
  starter: "markdown-intro",
  snippets: [header, emphasis, bulletedList, link, codeBlock],
});
