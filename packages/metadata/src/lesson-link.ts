import { createContext, useContext } from "solid-js";
import type { LessonId } from "./lesson-ids.generated";

export type ResolvedLessonLink = {
  href: string;
  unitTitle: string;
  chapterTitle: string;
  lessonTitle: string;
};

export type LessonLinkResolver = {
  resolve(to: LessonId): ResolvedLessonLink | undefined;
};

export const LessonLinkContext = createContext<LessonLinkResolver | null>(null);

export function useLessonLinkResolver(): LessonLinkResolver | null {
  return useContext(LessonLinkContext);
}

export type { LessonId };
