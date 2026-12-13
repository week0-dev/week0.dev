import { defineLesson } from "../../../../lib/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "constants",
  title: "Constants and final",
  kind: "console",
  estMinutes: 9,
  difficulty: 2,
  importance: "useful",
  starter: "variables-skeleton",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
