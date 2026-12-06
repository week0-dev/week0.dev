import { defineLesson } from "../../../../lib/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "for-loops",
  title: "For loops",
  kind: "code",
  estMinutes: 14,
  difficulty: 2,
  importance: "essential",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
