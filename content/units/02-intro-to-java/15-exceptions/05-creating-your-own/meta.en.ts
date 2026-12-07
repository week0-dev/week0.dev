import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "creating-your-own-exceptions",
  title: "Creating your own exceptions",
  kind: "code",
  estMinutes: 10,
  difficulty: 3,
  importance: "niche",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
