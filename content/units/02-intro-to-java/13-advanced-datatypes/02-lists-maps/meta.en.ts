import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "lists-maps",
  title: "Lists and maps",
  kind: "code",
  estMinutes: 20,
  difficulty: 3,
  importance: "essential",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
