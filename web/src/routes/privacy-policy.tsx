import { createFileRoute } from "@tanstack/solid-router";
import { lazy, Suspense } from "solid-js";
import { Dynamic } from "solid-js/web";
import { MarkdownCopy } from "@week0/markdown/copy";
import { content } from "@week0/content";
import { Footer } from "~/components/Footer/Footer";
import { TopBar } from "~/components/TopBar/TopBar";
import { pageHead } from "~/lib/head/page-head";
import { webPageJsonLd } from "@week0/jsonld";
import { LOCALES } from "@week0/i18n";
import { useLocale } from "@week0/i18n/hooks";
import { reqLocale } from "@week0/i18n/server";
import { currentOrigin } from "~/lib/head/current-origin";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;

export const Route = createFileRoute("/privacy-policy")({
  head: () => {
    const title = `Privacy Policy - ${SITE_NAME}`;
    const description = `How ${SITE_NAME} handles your data.`;
    return pageHead({
      path: "/privacy-policy",
      locales: LOCALES,
      title,
      description,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: title,
      jsonld: webPageJsonLd({
        origin: currentOrigin(),
        locale: reqLocale(),
        path: "/privacy-policy",
        name: title,
        description,
      }),
      extraLinks: [
        { rel: "alternate", type: "text/markdown", href: "/privacy-policy.md" },
      ],
    });
  },
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
  const locale = useLocale();
  // Load the MDX body via Solid's `lazy()` so Suspense handles the
  // dynamic import at both SSR and client hydration. Can't put the
  // Component in the loader - seroval rejects function serialization
  // between server and client.
  const Body = lazy(() =>
    content
      .loadStaticPage("privacy-policy", locale())
      .then((C) => ({ default: C })),
  );
  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl px-6 py-6 prose dark:prose-invert">
        <div class="not-prose flex items-center justify-end gap-4">
          <MarkdownCopy markdownUrl="/privacy-policy.md" />
        </div>
        <Suspense>
          <Dynamic component={Body} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
