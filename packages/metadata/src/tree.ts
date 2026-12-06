// Generic three-level tree navigation. Takes an already-built index as
// input — the glob-based builder lives in content/lib/index-builder.ts
// because its import.meta.glob calls can only be resolved there.
//
// Constrained via `extends` so call sites pay no type-parameter tax:
// `iterLessons(index)` infers U/C/L from the shape of the index passed in.

type LessonLike = { readonly order: number; readonly slug: string };
type ChapterLike<L extends LessonLike> = {
  readonly order: number;
  readonly slug: string;
  readonly lessons: readonly L[];
};
type UnitLike<L extends LessonLike, C extends ChapterLike<L>> = {
  readonly order: number;
  readonly slug: string;
  readonly chapters: readonly C[];
};
type IndexLike<U> = { readonly units: readonly U[] };

export type LessonLocation<U, C, L> = {
  readonly unit: U;
  readonly chapter: C;
  readonly lesson: L;
};

export function* iterLessons<
  L extends LessonLike,
  C extends ChapterLike<L>,
  U extends UnitLike<L, C>,
>(index: IndexLike<U>): Generator<LessonLocation<U, C, L>> {
  for (const unit of index.units) {
    for (const chapter of unit.chapters) {
      for (const lesson of chapter.lessons) {
        yield { unit, chapter, lesson };
      }
    }
  }
}

export function findLesson<
  L extends LessonLike,
  C extends ChapterLike<L>,
  U extends UnitLike<L, C>,
>(
  index: IndexLike<U>,
  unitSlug: string,
  chapterSlug: string,
  lessonSlug: string,
): LessonLocation<U, C, L> | undefined {
  const unit = index.units.find((u) => u.slug === unitSlug);
  if (!unit) return undefined;
  const chapter = unit.chapters.find((c) => c.slug === chapterSlug);
  if (!chapter) return undefined;
  const lesson = chapter.lessons.find((l) => l.slug === lessonSlug);
  if (!lesson) return undefined;
  return { unit, chapter, lesson } as LessonLocation<U, C, L>;
}

export function findNextMatchingLesson<
  L extends LessonLike,
  C extends ChapterLike<L>,
  U extends UnitLike<L, C>,
>(
  index: IndexLike<U>,
  unitSlug: string,
  chapterSlug: string,
  lessonSlug: string,
  predicate: (lesson: L) => boolean,
): LessonLocation<U, C, L> | undefined {
  let past = false;
  for (const unit of index.units) {
    for (const chapter of unit.chapters) {
      for (const lesson of chapter.lessons) {
        if (!past) {
          if (
            unit.slug === unitSlug &&
            chapter.slug === chapterSlug &&
            lesson.slug === lessonSlug
          ) {
            past = true;
          }
          continue;
        }
        if (predicate(lesson)) {
          return { unit, chapter, lesson } as LessonLocation<U, C, L>;
        }
      }
    }
  }
  return undefined;
}

export function findAdjacentLessons<
  L extends LessonLike,
  C extends ChapterLike<L>,
  U extends UnitLike<L, C>,
>(
  index: IndexLike<U>,
  unitSlug: string,
  chapterSlug: string,
  lessonSlug: string,
): {
  prev?: LessonLocation<U, C, L>;
  next?: LessonLocation<U, C, L>;
} {
  const flat: LessonLocation<U, C, L>[] = [];
  for (const unit of index.units) {
    for (const chapter of unit.chapters) {
      for (const lesson of chapter.lessons) {
        flat.push({ unit, chapter, lesson } as LessonLocation<U, C, L>);
      }
    }
  }
  const i = flat.findIndex(
    (loc) =>
      loc.unit.slug === unitSlug &&
      loc.chapter.slug === chapterSlug &&
      loc.lesson.slug === lessonSlug,
  );
  if (i < 0) return {};
  return { prev: flat[i - 1], next: flat[i + 1] };
}
