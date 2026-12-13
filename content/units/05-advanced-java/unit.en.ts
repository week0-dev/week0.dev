import { defineUnit } from "../../lib/define";

export default defineUnit({
  id: "advanced-java",
  title: "Advanced Java",
  sections: [
    {
      beforeChapter: "what-really-is-java",
      title: "Foundations, formalized",
      description: "What you glossed over earlier, now with the real names.",
      tint: "success",
    },
    {
      beforeChapter: "oop",
      title: "Object oriented",
      description:
        "You'll learn how to model complicated relationships and behavior using Java Classes and Methods",
      tint: "danger",
    },
    {
      beforeChapter: "interacting-with-files",
      title: "Final project",
      description:
        "You'll build a scouting app from scratch. It'll test everything that you know.",
      tint: "primary",
    },
  ],
});
