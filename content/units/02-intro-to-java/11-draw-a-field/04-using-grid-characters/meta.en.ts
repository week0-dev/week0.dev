import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "using-grid-characters",
  title: "Using grid characters",
  kind: "code",
  estMinutes: 12,
  difficulty: 3,
  importance: "useful",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
