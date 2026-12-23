// Java playground. Pairs the PlaygroundShell with the single code
// worker factory.

import { createFileRoute, useNavigate } from "@tanstack/solid-router";
import * as v from "valibot";
import { Show } from "solid-js";
import { TopBar } from "~/components/TopBar/TopBar";
import { PlaygroundShell } from "~/components/PlaygroundShell";
import { createCodeClient } from "@week0/workers";
import { pageHead } from "~/lib/head/page-head";
import { webPageJsonLd } from "@week0/jsonld";
import { content } from "@week0/content";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;
import { LOCALES } from "@week0/i18n";
import { reqLocale } from "@week0/i18n/server";
import { currentOrigin } from "~/lib/head/current-origin";

const SearchSchema = v.object({
  s: v.optional(v.string()),
  project: v.optional(v.string()),
});

export const Route = createFileRoute("/playground/java")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  head: () => {
    const title = `Java Playground - ${SITE_NAME}`;
    const description = `Java compile-and-run playground.`;
    return pageHead({
      path: "/playground/java",
      locales: LOCALES,
      title,
      description,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: title,
      jsonld: webPageJsonLd({
        origin: currentOrigin(),
        locale: reqLocale(),
        path: "/playground/java",
        name: title,
        description,
      }),
    });
  },
  component: PlaygroundJava,
});

function PlaygroundJava() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  return (
    <div class="grid h-dvh grid-rows-[auto_1fr]">
      <TopBar />
      <main class="min-h-0">
        <Show
          when={search().s}
          fallback={
            <div class="mx-auto max-w-2xl px-6 py-16 text-center">
              <p class="text-sm text-foreground-muted">No starter selected.</p>
              <button
                type="button"
                onClick={() => navigate({ to: "/playground" })}
                class="mt-4 rounded border border-background-offset px-4 py-2 text-sm hover:bg-background-offset"
              >
                Pick a starter
              </button>
            </div>
          }
        >
          {(starterId) => (
            <PlaygroundShell
              variant="java"
              createClient={createCodeClient}
              starterId={starterId()}
              projectId={search().project ?? null}
              navigate={navigate}
            />
          )}
        </Show>
      </main>
    </div>
  );
}
