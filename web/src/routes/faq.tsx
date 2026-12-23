import { createFileRoute } from "@tanstack/solid-router";
import { createMemo, lazy, Suspense } from "solid-js";
import { Dynamic } from "solid-js/web";
import { MarkdownCopy } from "@week0/markdown/copy";
import {
  content,
  type LessonId,
  type LessonLinkResolver,
} from "@week0/content";
import { Footer } from "~/components/Footer/Footer";
import { TopBar } from "~/components/TopBar/TopBar";
import { LOCALES } from "@week0/i18n";
import { useLocale, useLocalizedHref } from "@week0/i18n/hooks";
import { reqLocale } from "@week0/i18n/server";
import { currentOrigin } from "~/lib/head/current-origin";
import { faqJsonLd } from "@week0/jsonld";
import { pageHead } from "~/lib/head/page-head";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;

export const Route = createFileRoute("/faq")({
  head: () =>
    pageHead({
      path: "/faq",
      locales: LOCALES,
      title: `FAQ - ${SITE_NAME}`,
      description: `Frequently asked questions about ${SITE_NAME}.`,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: `FAQ - ${SITE_NAME}`,
      jsonld: faqJsonLd({ origin: currentOrigin(), locale: reqLocale() }),
      extraLinks: [
        { rel: "alternate", type: "text/markdown", href: "/faq.md" },
      ],
    }),
  component: FaqPage,
});

function FaqPage() {
  const locale = useLocale();
  const localizeHref = useLocalizedHref();
  // Load the MDX body via Solid's `lazy()` so Suspense handles the
  // dynamic import at both SSR and client hydration. Can't put the
  // Component in the loader - seroval rejects function serialization
  // between server and client.
  const Body = lazy(() =>
    content.loadStaticPage("faq", locale()).then((C) => ({ default: C })),
  );
  const index = createMemo(() => content.index.get(locale()));
  const resolver = (): LessonLinkResolver => ({
    resolve: (to: LessonId) => {
      const [u, c, l] = to.split("/");
      if (!u || !c || !l) return undefined;
      const hit = content.findLesson(index(), u, c, l);
      if (!hit) return undefined;
      return {
        href: localizeHref(`/units/${u}/${c}/${l}`),
        unitTitle: hit.unit.title,
        chapterTitle: hit.chapter.title,
        lessonTitle: hit.lesson.title,
      };
    },
  });
  const LessonLinkCtx = content.contexts.LessonLink;
  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl px-6 py-6 prose dark:prose-invert">
        <div class="not-prose flex items-center justify-between gap-4">
          <h1 class="text-3xl font-semibold tracking-tight">FAQ</h1>
          <MarkdownCopy markdownUrl="/faq.md" />
        </div>
        <LessonLinkCtx.Provider value={resolver()}>
          <Suspense>
            <Dynamic component={Body} />
          </Suspense>
        </LessonLinkCtx.Provider>
      </main>
      <Footer />
    </>
  );
}
