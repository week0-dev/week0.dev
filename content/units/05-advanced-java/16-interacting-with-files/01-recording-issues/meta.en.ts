import { defineLesson } from "@week0/metadata/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "recording-issues",
  title: "Recording issues",
  kind: "console",
  estMinutes: 12,
  difficulty: 2,
  importance: "essential",
  starter: "main-hello-world",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
