import { defineQuestion } from "../../../../lib/define";
export const printlnOutput = defineQuestion({
  id: "println-output",
  kind: "multiple-choice",
  prompt: <>Quizzes are meant to:</>,
  choices: [
    <>Make you feel bad</>,
    <>Prove you're stupid</>,
    <>Help you identify where you can still learn</>,
  ],
  answer: 2,
});

export const classKeyword = defineQuestion({
  id: "class-keyword",
  kind: "multiple-choice",
  prompt: <>Which is NOT a lesson importance classifier used in our courses</>,
  choices: ["essential", "useful", "niche", "pointless"],
  answer: 3,
});

// TODO: We can do "put the courses in order" once we have more than two courses lol
export const orderOfExecution = defineQuestion({
  id: "order-of-execution",
  kind: "drag-to-reorder",
  prompt: (
    <>This is a drag question. You won't see it often, put them in order.</>
  ),
  items: [<>A</>, <>B</>, <>C</>, <>D</>],
});

export const writeMarkdown = defineQuestion({
  id: "write-markdown",
  kind: "code-markdown",
  prompt: (
    <>
      <p>
        This is a text entry question. Usually it'll require writing a bit of code
        to do something.
      </p>
      <p>
        For now, try writing a simple markdown file that explains your reasoning
        for wanting to code. This is entirely for fun, any answer counts, and we never look
        at them.
      </p>
    </>
  ),
  test: (content) => {
    if (content.length > 0) {
      return "Congrats! You wrote something.";
    } else {
      return "At least write something...";
    }
  },
});

export default [printlnOutput, classKeyword, orderOfExecution, writeMarkdown] as const;
