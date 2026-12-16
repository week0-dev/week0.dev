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
  title: "Yarrr welcome to the editor",
  kind: "code",
  estMinutes: 8,
  difficulty: 1,
  importance: "essential",
  conceptSummary:
    "yarr this be the editor. ye fingers will type code for yer first time",
  recording: "4f8fa90d9f2752d779808be65a7f662537032dd00a872d612fd2b3655035a64c",
  starter: "markdown-intro",
  snippets: [header, emphasis, bulletedList, link, codeBlock],
});
