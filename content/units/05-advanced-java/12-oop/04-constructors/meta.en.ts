import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "constructors",
  title: "Constructors",
  kind: "console",
  estMinutes: 14,
  difficulty: 3,
  importance: "essential",
  starter: "oop-skeleton",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
