import { createFileRoute } from "@tanstack/solid-router";
import { MarkdownCopy } from "@week0/markdown/copy";
// TODO(wave-6): migrate to content.loadStaticPage("terms-of-service", locale).
import TermsOfServiceBody from "../../../content/terms_of_service/body.en.mdx";
import { Footer } from "~/components/Footer/Footer";
import { TopBar } from "~/components/TopBar/TopBar";
import { pageHead } from "~/lib/page-head";
import { webPageJsonLd } from "@week0/jsonld";
import { SITE_NAME, SITE_DESCRIPTION } from "@week0/content";
import { getLocale, getUrlOrigin, locales } from "~/paraglide/runtime";

export const Route = createFileRoute("/terms-of-service")({
  head: () => {
    const title = `Terms of Service — ${SITE_NAME}`;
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
  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl px-6 py-6 prose dark:prose-invert">
        <div class="not-prose flex items-center justify-end gap-4">
          <MarkdownCopy markdownUrl="/terms-of-service.md" />
        </div>
        <TermsOfServiceBody />
      </main>
      <Footer />
    </>
  );
}
