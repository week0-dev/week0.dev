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
import { SITE_NAME, SITE_DESCRIPTION } from "@week0/content";
import { getLocale, getUrlOrigin } from "~/paraglide/runtime";
import { ogUrlFor, ogMetaTags } from "~/lib/og";
import { ensureOgServerFn } from "~/server/og";
import { buildAlternateLinks } from "~/lib/alternates";
import { homeJsonLd } from "@week0/jsonld";

const SearchSchema = v.object({});

export const Route = createFileRoute("/")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  staleTime: Infinity,
  shouldReload: false,
  head: () => {
    const locale = getLocale();
    const origin = getUrlOrigin();
    const canonicalUrl = `${origin}/${locale}/`;
    const ogImageUrl = `${origin}${ogUrlFor({
      kind: "home",
      description: SITE_DESCRIPTION,
    })}`;
    return {
      meta: [
        { title: SITE_NAME },
        { name: "description", content: SITE_DESCRIPTION },
        ...ogMetaTags({
          title: SITE_NAME,
          description: SITE_DESCRIPTION,
          url: canonicalUrl,
          imageUrl: ogImageUrl,
          imageAlt: SITE_NAME,
          type: "website",
          siteName: SITE_NAME,
          locale,
        }),
      ],
      links: [
        ...buildAlternateLinks({
          origin,
          path: "/",
          locales: ["en", "pirate"],
        }),
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(homeJsonLd({ origin, locale })),
        },
      ],
    };
  },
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
