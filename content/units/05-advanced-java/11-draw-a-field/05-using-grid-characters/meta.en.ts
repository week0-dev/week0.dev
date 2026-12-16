import { defineLesson } from "@week0/metadata/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "using-grid-characters",
  title: "Using grid characters",
  kind: "console",
  estMinutes: 12,
  difficulty: 3,
  importance: "useful",
  starter: "main-hello-world",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
