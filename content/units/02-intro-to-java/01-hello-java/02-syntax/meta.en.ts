import { defineLesson } from "../../../../lib/define";
import { mainClassBundle } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "syntax",
  title: "Introduction to syntax",
  kind: "code",
  estMinutes: 12,
  difficulty: 1,
  importance: "essential",
  starter: "main-hello-world",
  snippets: [...mainClassBundle],
});
