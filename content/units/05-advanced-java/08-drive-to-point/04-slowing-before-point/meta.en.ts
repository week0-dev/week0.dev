import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "slowing-before-point",
  title: "Slowing down before the point",
  kind: "console",
  estMinutes: 15,
  difficulty: 4,
  importance: "useful",
  starter: "main-hello-world",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
