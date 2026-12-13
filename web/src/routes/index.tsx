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

const SearchSchema = v.object({});

export const Route = createFileRoute("/")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  staleTime: Infinity,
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
