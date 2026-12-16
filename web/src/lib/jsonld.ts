// Schema.org JSON-LD builders. Each function returns a plain object;
// the caller is responsible for JSON.stringify at the injection site
// (route `head().scripts[]` with `type: "application/ld+json"`).
//
// Multilingual strategy: every page-level builder takes `locale` and
// stamps it into `inLanguage`. Localized name/description already come
// from `getContentIndex(locale)`, so once `meta.pirate.ts` / `unit.pirate.ts`
// files ship, the pirate pages ship pirate-localized JSON-LD with no
// code change. Translation cross-links are expressed via hreflang in
// the HTML head (see ~/lib/alternates) and the sitemap, not via
// JSON-LD `workTranslation` — Google treats both signals the same and
// hreflang is the documented minimum.

import {
  SITE_NAME,
  SITE_DESCRIPTION,
  SITE_LOGO_PATH,
  DISCORD_URL,
  GITHUB_URL,
} from "@week0/content";
import type {
  IndexedUnit,
  IndexedChapter,
  IndexedLesson,
  LessonKind,
} from "~/lib/content";

type JsonLdObject = Record<string, unknown>;

function compact<T extends JsonLdObject>(obj: T): T {
  const out: JsonLdObject = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (typeof v === "string" && v.length === 0) continue;
    out[k] = v;
  }
  return out as T;
}

function learningResourceType(kind: LessonKind): string {
  switch (kind) {
    case "reading":
      return "Reading";
    case "code":
    case "console":
      return "Coding exercise";
    case "practice":
      return "Practice exercise";
    case "sim":
    case "simulate":
      return "Simulation";
    case "wire":
      return "Wiring exercise";
    case "quiz":
      return "Quiz";
  }
}

// WebSite + Organization describe the brand, not a particular page.
// `inLanguage: "en"` reflects the site's primary authoring language;
// per-page entities below carry their own request locale.
export function siteJsonLd(origin: string): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${origin}#website`,
        name: SITE_NAME,
        url: `${origin}/`,
        description: SITE_DESCRIPTION,
        inLanguage: "en",
      },
      {
        "@type": "Organization",
        "@id": `${origin}#organization`,
        name: SITE_NAME,
        url: `${origin}/`,
        logo: `${origin}${SITE_LOGO_PATH}`,
        sameAs: [DISCORD_URL, GITHUB_URL],
      },
    ],
  };
}

export function lessonJsonLd(args: {
  unit: IndexedUnit;
  chapter: IndexedChapter;
  lesson: IndexedLesson;
  origin: string;
  locale: string;
  imageUrl?: string;
}): JsonLdObject {
  const { unit, chapter, lesson, origin, locale, imageUrl } = args;
  const url = `${origin}/${locale}/units/${unit.slug}/${chapter.slug}/${lesson.slug}`;
  // Description fallback: author-written lesson summary → chapter
  // description → omit (per JSON-LD validator preference for missing
  // over empty).
  const description = lesson.conceptSummary?.trim() || chapter.description;
  return compact({
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: lesson.title,
    description,
    url,
    inLanguage: locale,
    isPartOf: {
      "@type": "Course",
      name: SITE_NAME,
      url: `${origin}/${locale}/`,
    },
    learningResourceType: learningResourceType(lesson.kind),
    educationalLevel: "beginner",
    image: imageUrl,
  });
}

export function unitJsonLd(args: {
  unit: IndexedUnit;
  origin: string;
  locale: string;
}): JsonLdObject {
  const { unit, origin, locale } = args;
  const url = `${origin}/${locale}/units/${unit.slug}`;
  let position = 0;
  const items: JsonLdObject[] = [];
  for (const chapter of unit.chapters) {
    for (const lesson of chapter.lessons) {
      position += 1;
      items.push({
        "@type": "ListItem",
        position,
        name: lesson.title,
        url: `${origin}/${locale}/units/${unit.slug}/${chapter.slug}/${lesson.slug}`,
      });
    }
  }
  return compact({
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: unit.title,
    description: unit.textDescription,
    url,
    inLanguage: locale,
    isPartOf: {
      "@type": "Course",
      name: SITE_NAME,
      url: `${origin}/${locale}/`,
    },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: items,
    },
  });
}

export type Breadcrumb = { name: string; url: string };

export function breadcrumbsJsonLd(crumbs: readonly Breadcrumb[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: c.url,
    })),
  };
}
