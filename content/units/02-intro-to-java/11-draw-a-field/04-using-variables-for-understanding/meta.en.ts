import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";

export const meta = defineLesson({
  id: "using-variables-for-understanding",
  title: "Using variables for understanding",
  kind: "code",
  estMinutes: 18,
  difficulty: 3,
  importance: "useful",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
