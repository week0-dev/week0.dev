import { createFileRoute } from "@tanstack/solid-router";
import { lazy, Suspense } from "solid-js";
import { Dynamic } from "solid-js/web";
import { MarkdownCopy } from "@week0/markdown/copy";
import { content } from "@week0/content";
import { Footer } from "~/components/Footer/Footer";
import { TopBar } from "~/components/TopBar/TopBar";
import { pageHead } from "~/lib/page-head";
import { webPageJsonLd } from "@week0/jsonld";
import { getLocale, getUrlOrigin, locales } from "~/paraglide/runtime";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;

export const Route = createFileRoute("/terms-of-service")({
  head: () => {
    const title = `Terms of Service - ${SITE_NAME}`;
    const description = `The terms you agree to when using ${SITE_NAME}.`;
    return pageHead({
      path: "/terms-of-service",
      locales,
      title,
      description,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: title,
      jsonld: webPageJsonLd({
        origin: getUrlOrigin(),
        locale: getLocale(),
        path: "/terms-of-service",
        name: title,
        description,
      }),
      extraLinks: [
        {
          rel: "alternate",
          type: "text/markdown",
          href: "/terms-of-service.md",
        },
      ],
    });
  },
  component: TermsOfServicePage,
});

function TermsOfServicePage() {
  // Load the MDX body via Solid's `lazy()` so Suspense handles the
  // dynamic import at both SSR and client hydration. Can't put the
  // Component in the loader - seroval rejects function serialization
  // between server and client.
  const Body = lazy(() =>
    content
      .loadStaticPage("terms-of-service", getLocale())
      .then((C) => ({ default: C })),
  );
  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl px-6 py-6 prose dark:prose-invert">
        <div class="not-prose flex items-center justify-end gap-4">
          <MarkdownCopy markdownUrl="/terms-of-service.md" />
        </div>
        <Suspense>
          <Dynamic component={Body} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
