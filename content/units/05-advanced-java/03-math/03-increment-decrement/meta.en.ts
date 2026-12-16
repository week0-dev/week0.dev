import { defineLesson } from "@week0/metadata/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "increment-decrement",
  title: "Increment and decrement",
  kind: "console",
  estMinutes: 8,
  difficulty: 2,
  importance: "useful",
  starter: "main-hello-world",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
