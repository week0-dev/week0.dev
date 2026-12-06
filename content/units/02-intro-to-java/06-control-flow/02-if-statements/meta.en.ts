import { defineLesson } from "../../../../lib/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "if-statements",
  title: "If statements",
  kind: "code",
  estMinutes: 12,
  difficulty: 2,
  importance: "essential",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
