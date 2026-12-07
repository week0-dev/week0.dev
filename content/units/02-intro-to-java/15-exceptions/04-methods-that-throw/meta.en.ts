import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "methods-that-throw",
  title: "Methods that throw an exception",
  kind: "code",
  estMinutes: 10,
  difficulty: 2,
  importance: "useful",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
