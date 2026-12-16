import { defineUnit } from "@week0/metadata/define";

export default defineUnit({
  id: "advanced-java",
  title: "Advanced Java",
  textDescription:
    "Everything past the basics: datatypes, control flow, OOP, exceptions, files, and a final project that ties it together.",
  sections: [
    {
      beforeChapter: "what-really-is-java",
      title: "Foundations again",
      description:
        "Java foundations taught you what a variable was. Now you'll learn all the different types of variables. Foundations taught you what a method was, now we'll learn the different types of methods. You get the picture.",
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
