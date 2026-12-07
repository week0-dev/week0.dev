import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "parsing-data-from-strings",
  title: "Parsing data from strings",
  kind: "code",
  estMinutes: 10,
  difficulty: 3,
  importance: "niche",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
