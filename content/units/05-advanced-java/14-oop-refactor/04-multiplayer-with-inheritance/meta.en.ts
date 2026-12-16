import { defineLesson } from "@week0/metadata/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "multiplayer-with-inheritance",
  title: "Make it local multiplayer with inheritance",
  kind: "console",
  estMinutes: 18,
  difficulty: 4,
  importance: "useful",
  starter: "main-hello-world",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
