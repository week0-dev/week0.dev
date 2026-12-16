import { defineUnit } from "@week0/metadata/define";

export default defineUnit({
  id: "java-foundations",
  title: "Java foundations",
  textDescription:
    "Move Gus through introductory tasks that cover the basics and some Object Oriented programming enough to reason about your first WPILib robot.",
  sections: [
    {
      beforeChapter: "the-basics",
      title: "Getting moving",
      description:
        "Drive Gus around and get comfortable reading the kind of code you'll be writing for the rest of the course.",
      tint: "success",
    },
    {
      beforeChapter: "objects",
      title: "Your first class",
      description:
        "Group related data and behavior together. You'll come back to this idea over and over.",
      tint: "danger",
    },
    {
      beforeChapter: "final-project",
      title: "Final project",
      description: "Tie it together: get Gus out of a maze.",
      tint: "primary",
    },
  ],
});
