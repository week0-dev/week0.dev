import { defineLesson } from "../../../../lib/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "strings",
  title: "Strings",
  kind: "console",
  estMinutes: 12,
  difficulty: 2,
  importance: "essential",
  starter: "main-hello-world",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
