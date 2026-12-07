import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "make-it-a-game",
  title: "Make it a game!",
  kind: "code",
  estMinutes: 20,
  difficulty: 4,
  importance: "useful",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
