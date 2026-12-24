// Card props are both what the card draws and what its cache key hashes:
// `cache-key.ts` covers every field here, drawn or not.

type LessonCardProps = {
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
  /** Rendered as a "Unit title - Chapter title" breadcrumb beneath the
   *  "Lesson" kicker. Titles rather than slugs so the card is readable. */
  unitTitle: string;
  chapterTitle: string;
};

type UnitCardProps = {
  kind: "unit";
  title: string;
  description: string;
  /** Lessons in the unit. Not drawn on the card, only hashed. */
  lessonCount: number;
};

type HomeCardProps = {
  kind: "home";
  /** The home card is special-cased: no title is rendered, because the
   *  site wordmark in the card's top row ("week0.dev") already names
   *  what you're looking at. The description is the whole body. */
  description: string;
};

export type OgCardProps = LessonCardProps | UnitCardProps | HomeCardProps;
