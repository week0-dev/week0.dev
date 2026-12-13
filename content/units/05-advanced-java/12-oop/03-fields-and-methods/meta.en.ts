import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "fields-and-methods",
  title: "Fields and methods",
  kind: "console",
  estMinutes: 18,
  difficulty: 3,
  importance: "essential",
  starter: "oop-skeleton",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
