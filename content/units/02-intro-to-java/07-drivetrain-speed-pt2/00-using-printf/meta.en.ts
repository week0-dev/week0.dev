import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";

export const meta = defineLesson({
  id: "using-printf",
  title: "Using printf to print numbers",
  kind: "code",
  estMinutes: 10,
  difficulty: 2,
  importance: "useful",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
