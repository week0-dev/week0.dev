import { createFileRoute } from "@tanstack/solid-router";
import { createMemo } from "solid-js";
import { MarkdownCopy } from "@week0/markdown/copy";
// TODO(wave-6): migrate to content.loadStaticPage("faq", locale).
import FaqBody from "../../../content/faq/body.en.mdx";
import {
  LessonLinkContext,
  type LessonId,
  type LessonLinkResolver,
} from "@week0/metadata/lesson-link";
import { Footer } from "~/components/Footer/Footer";
import { TopBar } from "~/components/TopBar/TopBar";
import { findLesson, getContentIndex } from "~/lib/content";
import {
  getLocale,
  getUrlOrigin,
  locales,
  localizeHref,
} from "~/paraglide/runtime";
import { faqJsonLd } from "@week0/jsonld";
import { pageHead } from "~/lib/page-head";
import { SITE_NAME, SITE_DESCRIPTION } from "@week0/content";

export const Route = createFileRoute("/faq")({
  head: () =>
    pageHead({
      path: "/faq",
      locales,
      title: `FAQ — ${SITE_NAME}`,
      description: `Frequently asked questions about ${SITE_NAME}.`,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: `FAQ — ${SITE_NAME}`,
      jsonld: faqJsonLd({ origin: getUrlOrigin(), locale: getLocale() }),
      extraLinks: [
        { rel: "alternate", type: "text/markdown", href: "/faq.md" },
      ],
    }),
  component: FaqPage,
});

function FaqPage() {
  const index = createMemo(() => getContentIndex(getLocale()));
  const resolver = (): LessonLinkResolver => ({
    resolve: (to: LessonId) => {
      const [u, c, l] = to.split("/");
      if (!u || !c || !l) return undefined;
      const hit = findLesson(index(), u, c, l);
      if (!hit) return undefined;
      return {
        href: localizeHref(`/units/${u}/${c}/${l}`),
        unitTitle: hit.unit.title,
        chapterTitle: hit.chapter.title,
        lessonTitle: hit.lesson.title,
      };
    },
  });
  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl px-6 py-6 prose dark:prose-invert">
        <div class="not-prose flex items-center justify-between gap-4">
          <h1 class="text-3xl font-semibold tracking-tight">FAQ</h1>
          <MarkdownCopy markdownUrl="/faq.md" />
        </div>
        <LessonLinkContext.Provider value={resolver()}>
          <FaqBody />
        </LessonLinkContext.Provider>
      </main>
      <Footer />
    </>
  );
}
