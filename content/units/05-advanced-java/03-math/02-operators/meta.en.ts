import { defineLesson } from "../../../../lib/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "operators",
  title: "Operators and precedence",
  kind: "console",
  estMinutes: 14,
  difficulty: 2,
  importance: "essential",
  starter: "main-hello-world",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
