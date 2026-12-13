import { defineLesson } from "../../../../lib/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "math",
  title: "Basic Math",
  kind: "console",
  estMinutes: 10,
  difficulty: 2,
  importance: "essential",
  starter: "main-hello-world",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
