import type {
  AboutPage,
  BreadcrumbList,
  CollectionPage,
  Course,
  FAQPage,
  Graph,
  LearningResource,
  WithContext,
} from "schema-dts";
import { FAQ_QUESTIONS } from "./faq.generated";
export { webPageJsonLd } from "./web-page";
import {
  content,
  type IndexedUnit,
  type IndexedChapter,
  type IndexedLesson,
  type LessonKind,
} from "@week0/content";

const {
  SITE_NAME,
  SITE_TAGLINE,
  SITE_DESCRIPTION,
  SITE_LOGO_PATH,
  DISCORD_URL,
  GITHUB_URL,
} = content.site;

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

// WebSite + Organization describe the brand; WebApplication claims the
// browser-IDE surface that every route sits inside. `inLanguage: "en"` on
// WebSite reflects the site's primary authoring language - per-page entities
// below carry their own request locale.
export function siteJsonLd(origin: string): Graph {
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
      {
        "@type": "WebApplication",
        "@id": `${origin}#webapp`,
        name: SITE_NAME,
        url: `${origin}/`,
        description: SITE_DESCRIPTION,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Any",
        browserRequirements:
          "Requires JavaScript and WebAssembly GC (Chrome 119+, Firefox 120+).",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        publisher: { "@id": `${origin}#organization` },
      },
    ],
  };
}

export function homeJsonLd(args: {
  origin: string;
  locale: string;
}): WithContext<Course> {
  const { origin, locale } = args;
  const url = `${origin}/${locale}/`;
  return {
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": `${url}#course`,
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    url,
    inLanguage: locale,
    provider: { "@id": `${origin}#organization` },
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "Online",
    },
  };
}

export function aboutJsonLd(args: {
  origin: string;
  locale: string;
}): WithContext<AboutPage> {
  const { origin, locale } = args;
  const url = `${origin}/${locale}/about`;
  return {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    "@id": `${url}#page`,
    name: `About ${SITE_NAME}`,
    description: `About ${SITE_NAME} - ${SITE_TAGLINE}`,
    url,
    inLanguage: locale,
    isPartOf: { "@id": `${origin}#website` },
    about: { "@id": `${origin}#organization` },
  };
}

export function faqJsonLd(args: {
  origin: string;
  locale: string;
}): WithContext<FAQPage> {
  const { origin, locale } = args;
  const url = `${origin}/${locale}/faq`;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    url,
    inLanguage: locale,
    isPartOf: { "@id": `${origin}#website` },
    mainEntity: FAQ_QUESTIONS.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: {
        "@type": "Answer",
        text: answer,
      },
    })),
  };
}

export function lessonJsonLd(args: {
  unit: IndexedUnit;
  chapter: IndexedChapter;
  lesson: IndexedLesson;
  origin: string;
  locale: string;
  imageUrl?: string;
}): WithContext<LearningResource> {
  const { unit, chapter, lesson, origin, locale, imageUrl } = args;
  const url = `${origin}/${locale}/units/${unit.slug}/${chapter.slug}/${lesson.slug}`;
  const description = lesson.conceptSummary?.trim() || chapter.description;

  return {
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
    ...(imageUrl ? { image: imageUrl } : {}),
  };
}

export function unitJsonLd(args: {
  unit: IndexedUnit;
  origin: string;
  locale: string;
}): WithContext<CollectionPage> {
  const { unit, origin, locale } = args;
  const url = `${origin}/${locale}/units/${unit.slug}`;
  let position = 0;
  const items: Array<{
    "@type": "ListItem";
    position: number;
    name: string;
    url: string;
  }> = [];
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
  return {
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
  };
}

export type Breadcrumb = { name: string; url: string };

export function breadcrumbsJsonLd(
  crumbs: readonly Breadcrumb[],
): WithContext<BreadcrumbList> {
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
