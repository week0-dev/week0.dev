import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "multiplayer-with-inheritance",
  title: "Make it local multiplayer with inheritance",
  kind: "code",
  estMinutes: 18,
  difficulty: 4,
  importance: "useful",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
