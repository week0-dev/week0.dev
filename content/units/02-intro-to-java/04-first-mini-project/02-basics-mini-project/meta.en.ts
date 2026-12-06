import { defineLesson } from "../../../../lib/define";
import { mainClassBundle, variablesAndMath } from "../../../../snippets/java";

export const meta = defineLesson({
    id: "basics-mini-project",
    title: "Project: drivetrain speed calculator",
    kind: "code",
    estMinutes: 25,
    difficulty: 3,
    importance: "essential",
    starter: "tip-calculator",
  snippets: [...mainClassBundle, ...variablesAndMath],
});
