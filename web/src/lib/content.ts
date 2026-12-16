import { content } from "@week0/content";
import type { Locale } from "~/paraglide/runtime";

// Thin shim over `@week0/content`'s shared registry so existing call sites
// keep using `~/lib/content` and we don't re-build the registry (and its
// per-locale index cache) a second time in the web bundle. Wave 6 migrates
// these consumers to the `content.*` namespace directly.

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

export function getContentIndex(locale: Locale) {
  return content.index.get(locale);
}
