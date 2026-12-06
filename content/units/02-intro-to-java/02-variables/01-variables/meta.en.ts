import { defineLesson } from "../../../../lib/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "variables",
  title: "Variables",
  kind: "code",
  estMinutes: 15,
  difficulty: 1,
  importance: "essential",
  starter: "variables-skeleton",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
