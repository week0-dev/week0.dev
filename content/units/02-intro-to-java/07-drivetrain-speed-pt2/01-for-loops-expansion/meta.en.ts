import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "for-loops-expansion",
  title: "Drivetrain speed calculator table",
  kind: "code",
  estMinutes: 25,
  difficulty: 3,
  importance: "essential",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
