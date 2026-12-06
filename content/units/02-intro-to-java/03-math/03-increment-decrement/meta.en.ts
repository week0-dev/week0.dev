import { defineLesson } from "../../../../lib/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "increment-decrement",
  title: "Increment and decrement",
  kind: "code",
  estMinutes: 8,
  difficulty: 2,
  importance: "useful",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
