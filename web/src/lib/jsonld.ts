import {
  content,
  type IndexedUnit,
  type IndexedChapter,
  type IndexedLesson,
  type LessonKind,
} from "@week0/content";

const { SITE_NAME, SITE_DESCRIPTION, SITE_LOGO_PATH, DISCORD_URL, GITHUB_URL } =
  content.site;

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
      description: SITE_DESCRIPTION,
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
