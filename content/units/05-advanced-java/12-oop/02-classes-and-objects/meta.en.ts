import { defineLesson } from "@week0/metadata/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "classes-and-objects",
  title: "Classes and objects",
  kind: "console",
  estMinutes: 16,
  difficulty: 3,
  importance: "essential",
  starter: "oop-skeleton",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
