import { defineLesson } from "../../../../lib/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "for-loops-expansion",
  title: "Drivetrain speed calculator table",
  kind: "console",
  estMinutes: 25,
  difficulty: 3,
  importance: "essential",
  starter: "main-hello-world",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
