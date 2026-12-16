import { defineLesson } from "@week0/metadata/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "advanced-string-methods",
  title: "Advanced string methods",
  kind: "console",
  estMinutes: 10,
  difficulty: 2,
  importance: "useful",
  starter: "main-hello-world",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
