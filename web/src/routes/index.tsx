import { createFileRoute } from "@tanstack/solid-router";
import { Show } from "solid-js";
import * as v from "valibot";
import { LandingLessons } from "~/components/Landing/LandingLessons";
import { LandingUnderDevelopment } from "~/components/Landing/LandingUnderDevelopment";
import { useEnvironment } from "~/lib/client/environment-context";
import {
  loadLessonsFinished,
  loadLessonsStarted,
} from "~/server/handlers/user/lesson-started";
import { loadPlacementPassedIds } from "~/server/handlers/user/placement";
import { content } from "@week0/content";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;
import { LOCALES } from "@week0/i18n";
import { reqLocale } from "@week0/i18n/server";
import { ensureOgServerFn } from "~/server/handlers/og";
import { pageHead } from "~/lib/head/page-head";
import { currentOrigin } from "~/lib/head/current-origin";
import { homeJsonLd } from "@week0/jsonld";

const SearchSchema = v.object({});

export const Route = createFileRoute("/")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  staleTime: Infinity,
  shouldReload: false,
  head: () =>
    pageHead({
      path: "/",
      locales: LOCALES,
      title: SITE_NAME,
      description: SITE_DESCRIPTION,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: SITE_NAME,
      jsonld: homeJsonLd({ origin: currentOrigin(), locale: reqLocale() }),
    }),
  loader: async () => {
    // Warm the home-page OG image alongside progress loads.
    const ogPromise = ensureOgServerFn({
      data: {
        kind: "home" as const,
        description: SITE_DESCRIPTION,
      },
    });
    try {
      const [started, finished, placement] = await Promise.all([
        loadLessonsStarted(),
        loadLessonsFinished(),
        loadPlacementPassedIds(),
        ogPromise,
      ]);
      return {
        startedEntries: started.map((r) => ({
          lessonId: r.lessonId,
          startedAt: r.createdAt,
        })),
        finishedEntries: finished.map((r) => ({
          lessonId: r.lessonId,
          finishedAt: r.createdAt,
        })),
        placementPassedIds: placement.lessonIds,
      };
    } catch {
      return {
        startedEntries: [] as { lessonId: string; startedAt: number }[],
        finishedEntries: [] as { lessonId: string; finishedAt: number }[],
        placementPassedIds: [] as string[],
      };
    }
  },
  component: Landing,
});

function Landing() {
  const loaderData = Route.useLoaderData();
  const environment = useEnvironment();
  return (
    <Show
      when={environment() !== "production"}
      fallback={<LandingUnderDevelopment />}
    >
      <LandingLessons data={loaderData} />
    </Show>
  );
}
