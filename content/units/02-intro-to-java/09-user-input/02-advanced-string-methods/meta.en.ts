import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "advanced-string-methods",
  title: "Advanced string methods",
  kind: "code",
  estMinutes: 10,
  difficulty: 2,
  importance: "useful",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
