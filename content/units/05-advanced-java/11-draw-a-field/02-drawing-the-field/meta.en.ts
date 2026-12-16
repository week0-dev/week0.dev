import { defineLesson } from "@week0/metadata/define";
import {
  mainClassBundle,
  variablesAndMath,
  PrintfSnippetBundle,
} from "../../../../snippets/java";
export const meta = defineLesson({
  id: "drawing-the-field",
  title: "Drawing the field",
  kind: "console",
  estMinutes: 15,
  difficulty: 3,
  importance: "essential",
  starter: "main-hello-world",
  recording: "e48a4cf6b9295df059489574722a1153368187a86e7a5d4203cda8861d7a5675",
  snippets: [...mainClassBundle, ...variablesAndMath, ...PrintfSnippetBundle],
});
