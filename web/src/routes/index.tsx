import { createFileRoute } from "@tanstack/solid-router";
import { createMemo, For, Show } from "solid-js";
import { NoHydration } from "solid-js/web";
import { iterLessons } from "@learnrobotics/metadata/tree";
import { useEnvironment } from "~/lib/environment-context";
import * as v from "valibot";
import { CourseRow } from "~/components/CourseRow/CourseRow";
import { FIRST } from "@learnrobotics/ui";
import { Footer } from "~/components/Footer/Footer";
import { Note } from "@learnrobotics/ui";
import { StatusIcon, statusLabel, type StatusLabels } from "@learnrobotics/ui";
import { TopBar } from "~/components/TopBar/TopBar";
import type { LessonStatus } from "~/lib/content";
import { getContentIndex } from "~/lib/content";
import { applyStatuses, buildProgress } from "~/lib/lesson-progress";
import {
  loadLessonsStarted,
  loadLessonsFinished,
} from "~/server/lesson-started";
import { loadPlacementPassedIds } from "~/server/placement";
import { getLocale, localizeHref } from "~/paraglide/runtime";
import { m } from "~/paraglide/messages";

const localizedStatusLabels = (): StatusLabels => ({
  todo: m.lesson_status_todo(),
  "in-progress": m.lesson_status_in_progress(),
  done: m.lesson_status_done(),
  "placement-passed": m.lesson_status_placement_passed(),
});

const legendOrder: LessonStatus[] = [
  "todo",
  "in-progress",
  "done",
  "placement-passed",
];

const SearchSchema = v.object({});

export const Route = createFileRoute("/")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  // Prevent the client from re-running this loader after hydration.
  // The server-rendered value is authoritative for progress icons; a
  // client re-run returns a new JSON identity for the same data and
  // tears down the hydrated <For> children, which Solid can't destroy
  // cleanly against the SSR'd DOM — the result is the chapter rendering
  // twice. Server fns we care about (markLessonStarted etc.) do their
  // own router.invalidate() when they want fresh data.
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
  const progress = createMemo(() =>
    buildProgress(
      loaderData().startedEntries ?? [],
      loaderData().finishedEntries ?? [],
    ),
  );
  const placementPassed = createMemo(
    () => new Set(loaderData().placementPassedIds ?? []),
  );
  const index = createMemo(() =>
    applyStatuses(
      getContentIndex(getLocale()),
      progress(),
      placementPassed(),
    ),
  );
  const resumeAnchor = () => {
    const locs = [...iterLessons(index())];
    const resume = locs.find((loc) => loc.lesson.status !== "done") ?? locs[0];
    return resume
      ? localizeHref(
          `/units/${resume.unit.slug}/${resume.chapter.slug}/${resume.lesson.slug}`,
        )
      : "#";
  };

  return (
    <>
      <TopBar />
      <main>
        <div class="mx-auto max-w-6xl max-md:px-2 min-md:px-4 pt-2">
          <div class="mb-2 space-y-3">
            <Show when={environment() === "production"}>
              <Note>{m.home_pre_alpha_notice()}</Note>
            </Show>
            <NoHydration>
              <noscript>
                <div
                  role="note"
                  class="rounded-md border-l-4 border-l-primary bg-background-offset px-4 py-3 text-sm"
                >
                  {m.home_noscript_prefix()}
                  <a
                    href="https://www.enable-javascript.com"
                    class="underline underline-offset-4 hover:text-primary"
                  >
                    {m.home_noscript_linktext()}
                  </a>
                  {m.home_noscript_suffix()}
                </div>
              </noscript>
            </NoHydration>
            <Note class="md:hidden">
              {m.home_mobile_notice_prefix()}
              <a
                href="mailto:contact@kennan.dev"
                class="underline underline-offset-4 hover:text-primary"
              >
                contact@kennan.dev
              </a>
              {m.home_mobile_notice_suffix()}
            </Note>
          </div>
          <section class="flex flex-col gap-6 py-2 md:flex-row md:items-center md:justify-between">
            <div class="max-w-2xl flex-1 space-y-3">
              <h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">
                {m.home_tagline_prefix()}
                <FIRST />
                {m.home_tagline_suffix()}
              </h1>
              <p class="text-sm text-foreground-muted">
                {m.home_affiliation_prefix()}
                <FIRST />
                {m.home_affiliation_suffix()}
              </p>
              <p class="text-sm text-foreground-muted">
                {m.home_systemcore_note()}
              </p>
              <p class="text-sm text-foreground-muted">
                {m.home_handwritten_prefix()}
                <a
                  href={localizeHref("/ai-transparency")}
                  class="underline underline-offset-4 hover:text-primary"
                >
                  {m.home_handwritten_linktext()}
                </a>
                {m.home_handwritten_suffix()}
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <a
                href={localizeHref("/placement")}
                class="rounded-md border border-background-offset px-4 py-2 text-sm font-medium transition-colors hover:bg-background-offset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-interactive-focus"
              >
                {m.home_cta_placement()}
              </a>
              <a
                href={resumeAnchor()}
                class="rounded-md bg-primary px-4 py-2 text-sm font-medium text-background shadow-sm transition-all hover:bg-primary hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-interactive-focus"
              >
                {m.home_cta_start()}
              </a>
            </div>
          </section>

          <ul class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 pb-2 text-xs text-foreground-muted border-b border-background-offset mb-4">
            <For each={legendOrder}>
              {(status) => (
                <li class="flex items-center gap-1.5">
                  <StatusIcon status={status} />
                  <span>{statusLabel(status, localizedStatusLabels())}</span>
                </li>
              )}
            </For>
          </ul>

          <For each={index().units}>
            {(course) => <CourseRow course={course} />}
          </For>

          <section class="mt-8 space-y-3 pt-6 text-center">
            <h2 class="text-lg font-semibold tracking-tight text-foreground-muted">
              {m.home_more_coming_soon()}
            </h2>
            <ol
              start={5}
              class="mx-auto grid w-fit grid-cols-1 gap-x-6 gap-y-1.5 list-decimal list-inside text-left text-sm text-foreground-muted sm:w-auto sm:max-w-xl sm:grid-cols-2"
            >
              <li>{m.home_upcoming_endofectors()}</li>
              <li>{m.home_upcoming_git()}</li>
              <li>{m.home_upcoming_drivetrains()}</li>
              <li>{m.home_upcoming_cs_concepts()}</li>
              <li>{m.home_upcoming_controls()}</li>
              <li>{m.home_upcoming_bezier()}</li>
            </ol>
          </section>
        </div>
        <Footer />
      </main>
    </>
  );
}
