import { defineLesson } from "../../../../lib/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "math",
  title: "Basic Math",
  kind: "code",
  estMinutes: 10,
  difficulty: 2,
  importance: "essential",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
