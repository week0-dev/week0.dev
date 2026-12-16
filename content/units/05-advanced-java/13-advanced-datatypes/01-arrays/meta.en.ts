import { defineLesson } from "@week0/metadata/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "arrays",
  title: "Arrays",
  kind: "console",
  estMinutes: 18,
  difficulty: 3,
  importance: "essential",
  starter: "main-hello-world",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
