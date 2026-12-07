import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "stopping-at-point",
  title: "Stopping at a point",
  kind: "code",
  estMinutes: 15,
  difficulty: 3,
  importance: "essential",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
