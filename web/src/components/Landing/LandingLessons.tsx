import { createMemo, For, Show } from "solid-js";
import { NoHydration } from "solid-js/web";
import { Link } from "@tanstack/solid-router";
import {
  closeModal,
  FIRST,
  Note,
  showModal,
  StartLearningModal,
  type StartLearningColumn,
} from "@week0/ui";
import {
  AnimatedKip,
  kipSleep,
  swerveSleep,
  wakeOnHover,
} from "@week0/animations/robot";
import { armVariants } from "@week0/2d-visualizations";
import { iterLessons, type LessonLocation } from "@week0/metadata/tree";
import { useShowContributing } from "@week0/db";
import { useIsMobile } from "@week0/utils";
import { UnitCard } from "~/components/UnitCard/UnitCard";
import { Footer } from "~/components/Footer/Footer";
import { TopBar } from "~/components/TopBar/TopBar";
import { useEnvironment } from "~/lib/environment-context";
import {
  getContentIndex,
  type IndexedChapter,
  type IndexedLesson,
  type IndexedUnit,
} from "~/lib/content";
import { applyStatuses, buildProgress } from "~/lib/lesson-progress";
import { m } from "~/paraglide/messages";
import { getLocale, localizeHref } from "~/paraglide/runtime";

export type LandingLessonsData = {
  startedEntries: { lessonId: string; startedAt: number }[];
  finishedEntries: { lessonId: string; finishedAt: number }[];
  placementPassedIds: string[];
};

type Location = LessonLocation<IndexedUnit, IndexedChapter, IndexedLesson>;

export function LandingLessons(props: { data: () => LandingLessonsData }) {
  const showContributing = useShowContributing();
  const isMobile = useIsMobile();
  const progress = createMemo(() =>
    buildProgress(
      props.data().startedEntries ?? [],
      props.data().finishedEntries ?? [],
    ),
  );

  const placementPassed = createMemo(
    () => new Set(props.data().placementPassedIds ?? []),
  );

  const index = createMemo(() =>
    applyStatuses(getContentIndex(getLocale()), progress(), placementPassed()),
  );

  const locationHref = (location: Location) =>
    `/units/${location.unit.slug}/${
      location.chapter.slug
    }/${location.lesson.slug}`;

  const isComplete = (l: IndexedLesson) =>
    l.status === "done" || l.status === "placement-passed";

  const locations = createMemo<Location[]>(
    () => [...iterLessons(index())] as Location[],
  );

  const firstLocation = () => locations()[0];
  const firstIncomplete = () => locations().find((l) => !isComplete(l.lesson));
  const firstIncompleteEssential = () =>
    locations().find(
      (l) => !isComplete(l.lesson) && l.lesson.importance === "essential",
    );

  const mostRecent = () => {
    let best: Location | undefined;
    let bestAt = -Infinity;
    for (const loc of locations()) {
      const at = loc.lesson.startedAt;
      if (at != null && at > bestAt) {
        bestAt = at;
        best = loc;
      }
    }
    return best;
  };
  const continueRecent = () => {
    const r = mostRecent();
    return r && !isComplete(r.lesson) ? r : undefined;
  };
  const nextAfterRecent = () => {
    const r = mostRecent();
    if (!r) return undefined;
    const list = locations();
    const idx = list.findIndex((l) => l.lesson.id === r.lesson.id);
    return idx >= 0 ? list[idx + 1] : undefined;
  };

  const startDirectHref = () => {
    const first = firstLocation();
    return first ? locationHref(first) : "#";
  };

  const shouldPromptOnStart = () => {
    const first = firstLocation();
    return !!first && isComplete(first.lesson);
  };

  const breadcrumb = (loc: Location) => ({
    unitTitle: loc.unit.title,
    chapterTitle: loc.chapter.title,
    lessonTitle: loc.lesson.title,
  });

  const buildColumns = (): StartLearningColumn[] => {
    const first = firstLocation();
    const incomplete = firstIncomplete();
    const essential = firstIncompleteEssential();
    const essentialDiffersFromIncomplete =
      essential != null && essential.lesson.id !== incomplete?.lesson.id;
    const recent = continueRecent();
    const next = nextAfterRecent();

    return [
      {
        heading: m.home_start_col_review(),
        options: first
          ? [
              {
                label: m.home_start_from_beginning(),
                href: locationHref(first),
                ...breadcrumb(first),
              },
            ]
          : [],
      },
      {
        heading: m.home_start_col_fill_gaps(),
        options: [
          ...(incomplete
            ? [
                {
                  label: m.home_start_first_incomplete({
                    name: incomplete.lesson.title,
                  }),
                  href: locationHref(incomplete),
                  ...breadcrumb(incomplete),
                },
              ]
            : []),
          ...(essentialDiffersFromIncomplete && essential
            ? [
                {
                  label: m.home_start_first_incomplete_essential({
                    name: essential.lesson.title,
                  }),
                  href: locationHref(essential),
                  ...breadcrumb(essential),
                },
              ]
            : []),
        ],
      },
      {
        heading: m.home_start_col_continue(),
        options: [
          ...(recent
            ? [
                {
                  label: m.home_start_continue_recent({
                    name: recent.lesson.title,
                  }),
                  href: locationHref(recent),
                  ...breadcrumb(recent),
                },
              ]
            : []),
          ...(next
            ? [
                {
                  label: m.home_start_next_after_recent({
                    name: next.lesson.title,
                  }),
                  href: locationHref(next),
                  ...breadcrumb(next),
                },
              ]
            : []),
        ],
      },
    ];
  };

  const onStartClick = (e: MouseEvent) => {
    if (!shouldPromptOnStart()) return;

    e.preventDefault();

    const columns = buildColumns();

    showModal(
      () => (
        <StartLearningModal
          title={m.home_start_modal_title()}
          columns={columns}
          onSelect={() => closeModal()}
        />
      ),
      isMobile()
        ? { size: "full", anchor: "center" }
        : {
            size: "lg",
            anchor: "center",
            placement: { rowStart: 2, rowEnd: 12 },
          },
    );
  };

  const environment = useEnvironment();

  return (
    <>
      <div class="relative z-10">
        <TopBar />
      </div>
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
          </div>
          <section class="flex flex-col-reverse gap-2 py-1 md:flex-row md:items-center md:justify-between md:gap-6">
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
                <Link
                  to="/ai-transparency"
                  class="underline underline-offset-4 hover:text-primary"
                >
                  {m.home_handwritten_linktext()}
                </Link>
                {m.home_handwritten_suffix()}
              </p>
              <div class="flex flex-wrap items-center gap-2 pt-2">
                <Link
                  to="/placement"
                  class="rounded-md border border-background-offset px-4 py-2 text-sm font-medium transition-colors hover:bg-background-offset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-interactive-focus"
                >
                  {m.home_cta_placement()}
                </Link>
                <Link
                  to={startDirectHref()}
                  onClick={onStartClick}
                  class="rounded-md bg-primary px-4 py-2 text-sm font-medium text-background shadow-sm transition-all hover:bg-primary hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-interactive-focus"
                >
                  {shouldPromptOnStart()
                    ? m.home_cta_continue()
                    : m.home_cta_start()}
                </Link>
              </div>
            </div>
            <div class="relative z-0 mx-auto -mt-8 -mb-32 w-80 shrink-0 md:-mt-4 md:-mb-28 md:w-[26rem]">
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
          </section>

          <For
            each={index().units.filter((u) => !u.hidden || showContributing())}
          >
            {(course) => <UnitCard course={course} />}
          </For>

          <section class="mt-8 space-y-3 pt-6 pb-10 text-center">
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
