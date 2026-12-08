import { createContentRegistry } from "@week0/content";
import { baseLocale, type Locale } from "~/paraglide/runtime";

export type {
  LessonDef,
  LessonKind,
  LessonImportance,
  LessonStatus,
  IndexedLesson,
  IndexedNonQuizLesson,
  IndexedChapter,
  IndexedUnit,
  UnitSectionDef,
  IndexedStarter,
  IndexedCompletedProject,
  ContentIndex,
} from "@week0/content";
export { findLesson } from "@week0/content";

const registry = createContentRegistry({ baseLocale });

export function getContentIndex(locale: Locale) {
  return registry.getContentIndex(locale);
}
