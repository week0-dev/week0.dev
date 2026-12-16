import { createFileRoute } from "@tanstack/solid-router";
import { Show } from "solid-js";
import * as v from "valibot";
import { LandingLessons } from "~/components/Landing/LandingLessons";
import { LandingUnderDevelopment } from "~/components/Landing/LandingUnderDevelopment";
import { useEnvironment } from "~/lib/environment-context";
import {
  loadLessonsFinished,
  loadLessonsStarted,
} from "~/server/lesson-started";
import { loadPlacementPassedIds } from "~/server/placement";
import { content } from "@week0/content";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;
import { getLocale, getUrlOrigin, locales } from "~/paraglide/runtime";
import { ensureOgServerFn } from "~/server/og";
import { pageHead } from "~/lib/page-head";
import { homeJsonLd } from "@week0/jsonld";

const SearchSchema = v.object({});

export const Route = createFileRoute("/")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  staleTime: Infinity,
  shouldReload: false,
  head: () =>
    pageHead({
      path: "/",
      locales,
      title: SITE_NAME,
      description: SITE_DESCRIPTION,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: SITE_NAME,
      jsonld: homeJsonLd({ origin: getUrlOrigin(), locale: getLocale() }),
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
