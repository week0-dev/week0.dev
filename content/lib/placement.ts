import type { QuizQuestion } from "./types";
import type { LessonId } from "@learnrobotics/metadata/ids";

export type PlacementQuestionEntry = {
  question: QuizQuestion;
  /** Lessons this question places the learner out of when answered correctly. */
  covers: readonly LessonId[];
};

export const definePlacementEntry = <const T extends PlacementQuestionEntry>(
  x: T,
): T => x;

export type PlacementTestDef = {
  id: string;
  title: string;
  /** Short blurb shown above the stepper. */
  blurb?: string;
  entries: readonly PlacementQuestionEntry[];
};

export const definePlacementTest = <const T extends PlacementTestDef>(
  x: T,
): T => x;
