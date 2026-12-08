import { defineUnit } from "../../lib/define";

export default defineUnit({
  id: "java-foundations",
  title: "Foundations of java",
  blurb:
    "The Java fundamentals. Start with syntax, write some Classes, and finish with a scouting app.",
  sections: [
    {
      beforeChapter: "hello-java",
      title: "Fundamentals",
      description: "What you need to get started",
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
