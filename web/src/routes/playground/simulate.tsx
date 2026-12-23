// Stub route. The WPILib-bearing simulator variant is offline while
// the bundling pipeline is reworked around practice-field. When WPILib
// bundling is reintroduced, replace this with a PlaygroundShell mount
// (see git history for the previous version).

import { createFileRoute } from "@tanstack/solid-router";
import { TopBar } from "~/components/TopBar/TopBar";
import { content } from "@week0/content";
import { pageHead } from "~/lib/head/page-head";
import { webPageJsonLd } from "@week0/jsonld";
import { LOCALES } from "@week0/i18n";
import { reqLocale } from "@week0/i18n/server";
import { currentOrigin } from "~/lib/head/current-origin";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;

export const Route = createFileRoute("/playground/simulate")({
  head: () => {
    const title = `WPILib Simulator - ${SITE_NAME}`;
    const description = `WPILib simulator playground - offline while the bundling pipeline is reworked.`;
    return pageHead({
      path: "/playground/simulate",
      locales: LOCALES,
      title,
      description,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: title,
      jsonld: webPageJsonLd({
        origin: currentOrigin(),
        locale: reqLocale(),
        path: "/playground/simulate",
        name: title,
        description,
      }),
    });
  },
  component: PlaygroundSimulateStub,
});

function PlaygroundSimulateStub() {
  return (
    <div class="grid h-dvh grid-rows-[auto_1fr]">
      <TopBar />
      <main class="min-h-0">
        <div class="mx-auto max-w-2xl px-6 py-16 text-center">
          <h1 class="text-2xl font-semibold tracking-tight">
            WPILib simulator — coming back soon
          </h1>
          <p class="mt-3 text-sm text-foreground-muted">
            This surface is offline while the bundling pipeline is reworked.
          </p>
        </div>
      </main>
    </div>
  );
}
