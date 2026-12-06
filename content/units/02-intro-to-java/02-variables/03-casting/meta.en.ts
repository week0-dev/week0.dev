import { defineLesson } from "../../../../lib/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "casting",
  title: "Casting between numeric types",
  kind: "code",
  estMinutes: 12,
  difficulty: 3,
  importance: "useful",
  starter: "variables-skeleton",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
