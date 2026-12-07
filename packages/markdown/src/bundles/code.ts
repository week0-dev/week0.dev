import {
  type CourseContext,
  courseContextBlocks,
  lessonBlock,
} from "./course-context";

export type CodePromptBundleInput = CourseContext & {
  lessonTitle?: string;
  lessonMarkdown: string;
  /** Code from the student's editor. */
  code?: string;
  /** Language fence for the code block. Defaults to java. */
  codeLanguage?: string;
  /** Compiler/runtime output. */
  output?: string;
  /** Overrides DEFAULT_CODE_SYSTEM_PROMPT when set to a non-empty string. */
  systemPrompt?: string | null;
};

export const DEFAULT_CODE_SYSTEM_PROMPT = `I'm a high-school FIRST Robotics student working on a coding exercise from week0.dev. My lesson, my code, and what happened when I ran it are below, along with an index of the chapter this lesson is in.

Please help me figure out what's going wrong so I can fix it myself and understand why:
- Explain the underlying concept and why my code behaves the way it does. For compiler errors, point to the line, say what the error means in plain words, and explain the rule.
- Use only concepts from this lesson and earlier ones. If the real explanation needs something I haven't learned, give a "good enough for now" version and tell me which lesson covers it. If I ask to go deeper, even beyond the course, do it, and tell me when you're going past what the course covers.
- Help me one step at a time: first point me to where the problem is, then name the concept, then show a small example of the idea that's different from my exercise. Only go further if I ask again.
- Don't write my corrected code or a full solution. Short snippets that illustrate a concept are fine; my lesson code, fixed, is not.
- If I'm close, ask me a guiding question.
- Explain enough that I actually understand: usually a paragraph or two. Go longer if I ask.`;

export function buildCodePromptBundle(input: CodePromptBundleInput): string {
  const lang = input.codeLanguage ?? "java";
  const code = input.code?.trim() ? input.code : "// (no code yet)";
  const output = input.output?.trim() ? input.output : "(no output yet)";
  const prompt = input.systemPrompt?.trim() || DEFAULT_CODE_SYSTEM_PROMPT;

  return [
    prompt,
    "",
    ...lessonBlock(input.lessonTitle, input.lessonMarkdown, input),
    ...courseContextBlocks(input),
    "<my_code>",
    "```" + lang,
    code,
    "```",
    "</my_code>",
    "",
    "<what_happened>",
    output,
    "</what_happened>",
    "",
  ].join("\n");
}
