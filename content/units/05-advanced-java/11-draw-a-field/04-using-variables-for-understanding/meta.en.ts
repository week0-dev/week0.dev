import { defineLesson } from "@week0/metadata/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";

export const meta = defineLesson({
  id: "using-variables-for-understanding",
  title: "Using variables for understanding",
  kind: "console",
  estMinutes: 18,
  difficulty: 3,
  importance: "useful",
  starter: "main-hello-world",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
