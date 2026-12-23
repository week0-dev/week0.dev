import { createFileRoute } from "@tanstack/solid-router";
import { Show, createMemo } from "solid-js";
import * as v from "valibot";
import {
  loadLessonsStarted,
  loadLessonsFinished,
} from "~/server/handlers/user/lesson-started";
import { loadPlacementPassedIds } from "~/server/handlers/user/placement";
import { applyStatuses, buildProgress } from "~/lib/content/lesson-progress";
import { content, type IndexedUnit } from "@week0/content";
import { useLocale } from "@week0/i18n/hooks";
import { reqLocale } from "@week0/i18n/server";
import { currentOrigin } from "~/lib/head/current-origin";
import { TopBar } from "~/components/TopBar/TopBar";
import { Footer } from "~/components/Footer/Footer";
import { CourseDetail } from "~/components/CourseDetail/CourseDetail";
import { unitJsonLd, breadcrumbsJsonLd, type Breadcrumb } from "@week0/jsonld";
import { pageHead } from "~/lib/head/page-head";
import type { UnitCardProps } from "@week0/og";
import { ensureOgServerFn } from "~/server/handlers/og";

const { SITE_NAME } = content.site;

const SearchSchema = v.object({});

// Shared between head() and loader() so both derive the same ogCacheKey -
// field drift here would mismatch the R2 object the loader primes vs. the
// URL the crawler fetches.
function unitOgCard(unit: IndexedUnit): UnitCardProps {
  return {
    kind: "unit",
    title: unit.title,
    description: unit.textDescription,
    lessonCount: unit.totals.lessonCount,
  };
}

export const Route = createFileRoute("/units/$unitSlug/")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  shouldReload: false,
  head: ({ params }) => {
    const locale = reqLocale();
    const origin = currentOrigin();
    const path = `/units/${params.unitSlug}`;
    const unit = content.index
      .get(locale)
      .units.find((u) => u.slug === params.unitSlug);
    if (!unit) return {};
    const canonicalUrl = `${origin}/${locale}${path}`;
    const ogCard = unitOgCard(unit);
    const crumbs: Breadcrumb[] = [
      { name: "Home", url: `${origin}/${locale}/` },
      { name: unit.title, url: canonicalUrl },
    ];
    return pageHead({
      path,
      locales: unit.locales,
      title: `${unit.title} — ${SITE_NAME}`,
      description: ogCard.description,
      ogCard,
      ogImageAlt: `${unit.title} — ${SITE_NAME}`,
      jsonld: [unitJsonLd({ unit, origin, locale }), breadcrumbsJsonLd(crumbs)],
    });
  },
  loader: async ({ params }) => {
    // Kick off OG image generation in parallel with user/progress.
    const unit = content.index
      .get(reqLocale())
      .units.find((u) => u.slug === params.unitSlug);
    const ogPromise = unit
      ? ensureOgServerFn({ data: unitOgCard(unit) })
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

type LoaderData = {
  startedEntries: { lessonId: string; startedAt: number }[];
  finishedEntries: { lessonId: string; finishedAt: number }[];
  placementPassedIds: string[];
};

function CourseDetailPage() {
  const params = Route.useParams();
  const locale = useLocale();
  const loaderData = Route.useLoaderData() as unknown as () =>
    LoaderData | undefined;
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
    applyStatuses(content.index.get(locale()), progress(), placementPassed()),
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
