import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "scaffolding-your-code",
  title: "Scaffolding your code",
  kind: "console",
  project: "scouting-app",
  estMinutes: 15,
  difficulty: 2,
  importance: "essential",
  starter: "main-hello-world",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
