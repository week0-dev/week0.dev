// Which social card a page gets.

import { content } from "@week0/content";
import { isLocale, type Locale } from "@week0/i18n";
import type { OgCardProps } from "@week0/og";

const { SITE_DESCRIPTION } = content.site;

/** Card for a locale-prefixed page path, e.g. `/en/units/foo`. */
export function ogCardPropsForLocalizedPath(
  pathname: string,
): OgCardProps | undefined {
  const [locale, ...rest] = pathname.replace(/^\//, "").split("/");
  if (!isLocale(locale)) return undefined;
  return ogCardPropsForPath(locale, rest.join("/"));
}

/** Card for a locale-stripped page path. Pages without a card of their own
 *  share the home card. Undefined for a unit or lesson that doesn't exist. */
function ogCardPropsForPath(
  locale: Locale,
  path: string,
): OgCardProps | undefined {
  const [root, unitSlug, chapterSlug, lessonSlug, ...rest] = path
    .split("/")
    .filter(Boolean);

  if (root !== "units") return { kind: "home", description: SITE_DESCRIPTION };
  if (!unitSlug || rest.length > 0) return undefined;

  const index = content.index.get(locale);
  if (!chapterSlug) {
    const unit = index.units.find((u) => u.slug === unitSlug);
    if (!unit) return undefined;
    return {
      kind: "unit",
      title: unit.title,
      description: unit.textDescription,
      lessonCount: unit.totals.lessonCount,
    };
  }

  if (!lessonSlug) return undefined;
  const hit = content.findLesson(index, unitSlug, chapterSlug, lessonSlug);
  if (!hit) return undefined;
  const { unit, chapter, lesson } = hit;
  return {
    kind: "lesson",
    title: lesson.title,
    description:
      lesson.conceptSummary?.trim() || chapter.description || SITE_DESCRIPTION,
    unitSlug: unit.slug,
    chapterSlug: chapter.slug,
    unitTitle: unit.title,
    chapterTitle: chapter.title,
  };
}
