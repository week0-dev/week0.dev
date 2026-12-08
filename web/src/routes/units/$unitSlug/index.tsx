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
import { getLocale } from "~/paraglide/runtime";
import { TopBar } from "~/components/TopBar/TopBar";
import { Footer } from "~/components/Footer/Footer";
import { CourseDetail } from "~/components/CourseDetail/CourseDetail";

const SearchSchema = v.object({});

export const Route = createFileRoute("/units/$unitSlug/")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  shouldReload: false,
  loader: async () => {
    try {
      const [started, finished, placement] = await Promise.all([
        loadLessonsStarted(),
        loadLessonsFinished(),
        loadPlacementPassedIds(),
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
    <div class="grid h-screen grid-rows-[auto_1fr]">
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
