import { createFileRoute } from "@tanstack/solid-router";
import { Footer } from "~/components/Footer/Footer";
import { TopBar } from "~/components/TopBar/TopBar";
import { pageHead } from "~/lib/head/page-head";
import { webPageJsonLd } from "@week0/jsonld";
import { content } from "@week0/content";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;
import { LOCALES } from "@week0/i18n";
import { reqLocale } from "@week0/i18n/server";
import { currentOrigin } from "~/lib/head/current-origin";

export const Route = createFileRoute("/ai-transparency")({
  head: () => {
    const title = `AI Transparency - ${SITE_NAME}`;
    const description = `Where and how AI is used across ${SITE_NAME}. All lessons are hand written, performed, and recorded by humans.`;
    return pageHead({
      path: "/ai-transparency",
      locales: LOCALES,
      title,
      description,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: title,
      jsonld: webPageJsonLd({
        origin: currentOrigin(),
        locale: reqLocale(),
        path: "/ai-transparency",
        name: title,
        description,
      }),
    });
  },
  component: AITransparency,
});

function AITransparency() {
  return (
    <>
      <TopBar />
      <main>
        <div class="mx-auto max-w-3xl space-y-10 px-6 py-12">
          <section class="space-y-3">
            <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">
              AI Transparency
            </h1>

            <section class="space-y-3 border-t border-background-offset pt-8">
              <h2 class="text-xl font-semibold tracking-tight">The rules</h2>
              <ul class="list-disc space-y-2 pl-6 text-foreground-muted">
                <li>
                  All lesson content is written by a real human. I write the
                  prose, I voice the lessons, and I demonstrate them in the
                  editor. If I don't feel like a student could reasonably follow
                  it, I rework it.
                </li>
                <li>
                  For writing, AI may be used in a limited editorial capacity,
                  critiques on conciseness and structure, or "this sentence
                  sounds clunky, what are 5 ways to write this?"
                </li>
                <li>
                  Where I dip into anything complicated, I provide links to
                  available high-quality public resources, and do the due
                  diligence on my side to make sure of accuracy.
                </li>
              </ul>
            </section>

            <p class="text-foreground-muted">Code is AI but i'll rewrite it.</p>
            <a
              href="mailto:contact@kennan.dev"
              class="text-foreground-muted underline"
            >
              contact@kennan.dev
            </a>
          </section>
        </div>
        <Footer />
      </main>
    </>
  );
}
