import { defineLesson } from "@week0/metadata/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "if-statements",
  title: "If statements",
  kind: "console",
  estMinutes: 12,
  difficulty: 2,
  importance: "essential",
  starter: "main-hello-world",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
