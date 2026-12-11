import { createFileRoute } from "@tanstack/solid-router";
import { createMemo, createSignal, For, Show } from "solid-js";
import * as v from "valibot";
import {
  AnimatedKip,
  kipSleep,
  swerveSleep,
  wakeOnHover,
} from "@week0/animations/robot";
import { armVariants } from "@week0/2d-visualizations";
import { Logo } from "@week0/ui";
import {
  computeCourseProgress,
  type CourseProgressCounts,
} from "~/components/CourseProgress/CourseProgress";
import { useEnvironment } from "~/lib/environment-context";
import { getContentIndex, type IndexedUnit } from "~/lib/content";
import { applyStatuses, buildProgress } from "~/lib/lesson-progress";
import { getLocale, localizeHref } from "~/paraglide/runtime";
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
  const [revealed, setRevealed] = createSignal(false);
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
    applyStatuses(getContentIndex(getLocale()), progress(), placementPassed()),
  );

  return (
    <div class="relative">
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 opacity-5 mix-blend-screen"
        style={{
          "background-image": "url(/tile-field.svg)",
          "background-repeat": "repeat",
          "background-size": "140px 140px",
          "background-position": "center",
        }}
      />
      <main>
        <div class="grid h-screen w-screen place-content-center grid-cols-[min(92vw,560px)] grid-rows-[auto_auto_auto]">
          <div class="col-span-full row-span-3 grid grid-rows-subgrid">
            <div class="-mb-20 flex justify-center">
              <Logo class="h-14 w-auto" />
            </div>
            <div class="flex items-end justify-center">
              <div class="aspect-square w-full">
                <AnimatedKip
                  drive={{
                    kind: "swerve",
                    topLeft: 30,
                    topRight: -30,
                    bottomLeft: -30,
                    bottomRight: 30,
                  }}
                  face={{ kind: "asleep" }}
                  arm={armVariants.stowed}
                  effects={["sleeping"]}
                  animations={[kipSleep(), swerveSleep(), wakeOnHover()]}
                />
              </div>
            </div>
            <section class="-mt-24 space-y-5 text-center">
              <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl md:text-5xl">
                This site is being developed, come back later!
              </h1>
              <Show when={environment() !== "production" && !revealed()}>
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  class="text-xs text-foreground-muted underline underline-offset-4 hover:text-primary"
                >
                  take me to it anyway
                </button>
              </Show>
            </section>
          </div>
        </div>

        <Show when={revealed()}>
          <div class="mx-auto max-w-2xl px-4 pb-16">
            <ul>
              <For each={index().units}>
                {(course) => <MiniCourseRow course={course} />}
              </For>
            </ul>
          </div>
        </Show>
      </main>
    </div>
  );
}

function MiniCourseRow(props: { course: IndexedUnit }) {
  const p = () => computeCourseProgress(props.course);
  const completed = () => p().done + p().placedOut;
  const href = () => localizeHref(`/units/${props.course.slug}`);
  return (
    <li>
      <a
        href={href()}
        class="-mx-2 block rounded border-t border-app-border px-2 py-4 hover:bg-background-offset"
      >
        <div class="flex items-baseline justify-between gap-4">
          <h2 class="text-sm font-medium text-primary">{props.course.title}</h2>
          <span class="font-mono text-xs tabular-nums text-foreground-subtle">
            {completed()} / {p().total}
          </span>
        </div>
        <p class="mt-1 text-xs text-foreground-muted">{props.course.blurb}</p>
        <div class="mt-2">
          <MiniProgress counts={p()} />
        </div>
      </a>
    </li>
  );
}

function MiniProgress(props: { counts: CourseProgressCounts }) {
  const pct = (n: number) =>
    props.counts.total === 0 ? 0 : (n / props.counts.total) * 100;

  return (
    <div
      class="flex h-1 overflow-hidden rounded-full bg-background-offset"
      role="progressbar"
      aria-valuenow={props.counts.done + props.counts.placedOut}
      aria-valuemin="0"
      aria-valuemax={props.counts.total}
    >
      <div
        class="h-full bg-diagnostic-info"
        style={{ width: `${pct(props.counts.placedOut)}%` }}
      />
      <div
        class="h-full bg-diagnostic-success"
        style={{ width: `${pct(props.counts.done)}%` }}
      />
      <div
        class="h-full bg-diagnostic-warning"
        style={{ width: `${pct(props.counts.started)}%` }}
      />
    </div>
  );
}
