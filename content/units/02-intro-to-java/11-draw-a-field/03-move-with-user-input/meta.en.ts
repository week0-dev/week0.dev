import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "move-with-user-input",
  title: "Move with user input",
  kind: "code",
  estMinutes: 18,
  difficulty: 3,
  importance: "essential",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
