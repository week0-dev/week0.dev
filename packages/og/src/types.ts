// Card props drive the card template AND the cache key - any field
// visible on the rendered image must be present here, and any field
// added here must be stirred into the hash in `cache-key.ts`. Adding a
// field without touching both files leaves stale cached images around.

export type OgCardKind = "lesson" | "unit" | "home";

export type LessonCardProps = {
  kind: "lesson";
  /** Lesson title, e.g. "Driving Gus to the Goal". */
  title: string;
  /** One-sentence description (lesson.conceptSummary || chapter.description). */
  description: string;
  /** Unit + chapter slugs. Not drawn on the card - folded into the
   *  cache key so two lessons with the same title/description but
   *  different URLs get distinct images. */
  unitSlug: string;
  chapterSlug: string;
  /** Rendered as a "Unit title · Chapter title" breadcrumb beneath the
   *  "Lesson" kicker. Titles rather than slugs so the card is readable. */
  unitTitle: string;
  chapterTitle: string;
};

export type UnitCardProps = {
  kind: "unit";
  title: string;
  description: string;
  /** Lessons in the unit - used for the "N lessons" subhead. */
  lessonCount: number;
};

export type HomeCardProps = {
  kind: "home";
  /** The home card is special-cased: no title is rendered, because the
   *  site wordmark in the card's top row ("week0.dev") already names
   *  what you're looking at. The description is the whole body. */
  description: string;
};

export type OgCardProps = LessonCardProps | UnitCardProps | HomeCardProps;
