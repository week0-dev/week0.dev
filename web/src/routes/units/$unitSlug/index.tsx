import { createFileRoute } from "@tanstack/solid-router";
import { Show, createMemo } from "solid-js";
import * as v from "valibot";
import {
  loadLessonsStarted,
  loadLessonsFinished,
} from "~/server/lesson-started";
import { loadPlacementPassedIds } from "~/server/placement";
import { applyStatuses, buildProgress } from "~/lib/lesson-progress";
import { getContentIndex } from "~/lib/content";
import { getLocale, getUrlOrigin } from "~/paraglide/runtime";
import { TopBar } from "~/components/TopBar/TopBar";
import { Footer } from "~/components/Footer/Footer";
import { CourseDetail } from "~/components/CourseDetail/CourseDetail";
import { unitJsonLd, breadcrumbsJsonLd, type Breadcrumb } from "@week0/jsonld";
import { buildAlternateLinks } from "~/lib/alternates";
import { ogUrlFor, ogMetaTags } from "~/lib/og";
import { ensureOgServerFn } from "~/server/og";
import { SITE_NAME, SITE_DESCRIPTION } from "@week0/content";

const SearchSchema = v.object({});

export const Route = createFileRoute("/units/$unitSlug/")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  shouldReload: false,
  head: ({ params }) => {
    const locale = getLocale();
    const origin = getUrlOrigin();
    const path = `/units/${params.unitSlug}`;
    const unit = getContentIndex(locale).units.find(
      (u) => u.slug === params.unitSlug,
    );
    if (!unit) return {};
    const canonicalUrl = `${origin}/${locale}${path}`;
    const description = unit.textDescription;
    const crumbs: Breadcrumb[] = [
      { name: "Home", url: `${origin}/${locale}/` },
      { name: unit.title, url: canonicalUrl },
    ];
    const ogImageUrl = `${origin}${ogUrlFor({
      kind: "unit",
      title: unit.title,
      description,
      lessonCount: unit.totals.lessonCount,
    })}`;
    return {
      meta: [
        { title: `${unit.title} — ${SITE_NAME}` },
        { name: "description", content: description },
        ...ogMetaTags({
          title: unit.title,
          description,
          url: canonicalUrl,
          imageUrl: ogImageUrl,
          imageAlt: `${unit.title} — ${SITE_NAME}`,
          type: "website",
          siteName: SITE_NAME,
          locale,
        }),
      ],
      links: [...buildAlternateLinks({ origin, path, locales: unit.locales })],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(unitJsonLd({ unit, origin, locale })),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify(breadcrumbsJsonLd(crumbs)),
        },
      ],
    };
  },
  loader: async ({ params }) => {
    // Kick off OG image generation in parallel with user/progress.
    const unit = getContentIndex(getLocale()).units.find(
      (u) => u.slug === params.unitSlug,
    );
    const ogPromise = unit
      ? ensureOgServerFn({
          data: {
            kind: "unit" as const,
            title: unit.title,
            description: unit.textDescription,
            lessonCount: unit.totals.lessonCount,
          },
        })
      : Promise.resolve({ url: undefined });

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
  component: CourseDetailPage,
});

function CourseDetailPage() {
  const params = Route.useParams();
  const loaderData = Route.useLoaderData();
  const progress = createMemo(() =>
    buildProgress(
      loaderData()?.startedEntries ?? [],
      loaderData()?.finishedEntries ?? [],
    ),
  );
  const placementPassed = createMemo(
    () => new Set(loaderData()?.placementPassedIds ?? []),
  );
  const index = createMemo(() =>
    applyStatuses(getContentIndex(getLocale()), progress(), placementPassed()),
  );
  const unit = () => index().units.find((u) => u.slug === params().unitSlug);

  return (
    <div class="grid h-dvh grid-rows-[auto_1fr]">
      <TopBar showReturnHint />
      <main class="overflow-y-auto">
        <Show
          when={unit()}
          fallback={
            <div class="mx-auto max-w-3xl px-6 py-16 text-center">
              <h1 class="text-2xl font-semibold">Course not found</h1>
              <p class="mt-2 text-foreground-muted">
                No course with slug <code>{params().unitSlug}</code>.
              </p>
            </div>
          }
        >
          {(u) => <CourseDetail unit={u()} />}
        </Show>
        <Footer />
      </main>
    </div>
  );
}
