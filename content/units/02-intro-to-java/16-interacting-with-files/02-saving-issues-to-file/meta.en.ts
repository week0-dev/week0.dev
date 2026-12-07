import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "saving-issues-to-file",
  title: "Saving issues as a file",
  kind: "code",
  estMinutes: 15,
  difficulty: 3,
  importance: "essential",
  showFileTree: true,
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
