import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "simulating-movement",
  title: "Simulating our robot's movement",
  kind: "code",
  estMinutes: 18,
  difficulty: 3,
  importance: "essential",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
