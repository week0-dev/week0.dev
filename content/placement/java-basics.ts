import { definePlacementEntry, definePlacementTest } from "../lib/placement";
import {
  printlnOutput,
  classKeyword,
  orderOfExecution,
} from "../units/02-intro-to-java/01-hello-java/06-hello-java-quiz/body.en";

export default definePlacementTest({
  id: "java-basics",
  title: "Java Basics Placement",
  blurb:
    "Answer a handful of questions. Each correct answer places you out of the lessons it covers so you can skip ahead.",
  entries: [
    definePlacementEntry({
      question: printlnOutput,
      covers: [
        "intro-to-java/hello-java/printing",
        "intro-to-java/hello-java/syntax",
      ],
    }),
    definePlacementEntry({
      question: classKeyword,
      covers: [
        "intro-to-java/hello-java/java-history",
        "intro-to-java/hello-java/syntax",
      ],
    }),
    definePlacementEntry({
      question: orderOfExecution,
      covers: [
        "intro-to-java/hello-java/naming",
        "intro-to-java/hello-java/comments",
      ],
    }),
  ],
});
