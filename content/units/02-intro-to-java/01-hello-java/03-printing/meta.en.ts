import { defineLesson } from "../../../../lib/define";
import { mainClassBundle } from "../../../../snippets/java";

export const meta = defineLesson({
  id: "printing",
  title: "Learn more about printing!",
  kind: "code",
  estMinutes: 7,
  difficulty: 1,
  importance: "essential",
  starter: "main-hello-world",
  snippets: [...mainClassBundle],
});
