import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "circle-buffer",
  title: "CircleBuffer",
  kind: "console",
  estMinutes: 20,
  difficulty: 4,
  importance: "niche",
  starter: "main-hello-world",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
