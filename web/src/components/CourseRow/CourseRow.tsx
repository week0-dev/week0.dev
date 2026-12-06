import { createSignal, For, Show } from "solid-js";
import { AiOutlineRight } from "solid-icons/ai/AiOutlineRight";
import { AiOutlineCloudDownload } from "solid-icons/ai/AiOutlineCloudDownload";
import { AiOutlineInfoCircle } from "solid-icons/ai/AiOutlineInfoCircle";
import { HoverCard, StatusIcon } from "@learnrobotics/ui";
import type {
  IndexedChapter,
  IndexedLesson,
  IndexedUnit,
  LessonImportance,
  LessonKind,
} from "~/lib/content";
import { localizeHref } from "~/paraglide/runtime";
import { createUnitDownloadedStatus } from "~/offline/status";

const kindLabel: Record<LessonKind, string> = {
  reading: "Read",
  code: "Code",
  sim: "Sim",
  quiz: "Quiz",
  wire: "Wire",
  simulate: "Sim",
};

const importanceLabel: Record<LessonImportance, string> = {
  essential: "Essential",
  useful: "Useful",
  niche: "Niche",
};

const importanceClass: Record<LessonImportance, string> = {
  essential: "border-foreground-muted text-primary",
  useful: "border-foreground-subtle text-foreground-muted",
  niche: "border-foreground-subtle text-foreground-subtle",
};

const COLLAPSED_STORAGE_KEY = "courseRow:collapsed";

function readCollapsed(): Set<string> {
  if (typeof localStorage === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(COLLAPSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

const [collapsedSlugs, setCollapsedSlugs] =
  createSignal<Set<string>>(readCollapsed());

function toggleCollapsed(slug: string) {
  setCollapsedSlugs((prev) => {
    const next = new Set(prev);
    if (next.has(slug)) next.delete(slug);
    else next.add(slug);
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify([...next]));
    }
    return next;
  });
}

export function CourseRow(props: { course: IndexedUnit }) {
  const expanded = () => !collapsedSlugs().has(props.course.slug);
  const offline = createUnitDownloadedStatus(() => props.course.slug);

  const progress = () => {
    const lessons = props.course.chapters.flatMap((c) => c.lessons);
    const done = lessons.filter((l) => l.status === "done").length;
    const started = lessons.filter((l) => l.status === "in-progress").length;
    const placedOut = lessons.filter(
      (l) => l.status === "placement-passed",
    ).length;
    return { done, started, placedOut, total: lessons.length };
  };

  return (
    <section class="py-4">
      <button
        type="button"
        onClick={() => toggleCollapsed(props.course.slug)}
        aria-expanded={expanded()}
        class="group flex w-full items-start gap-5 text-left"
      >
        <AiOutlineRight
          class="mt-2 shrink-0 text-2xl text-foreground-muted transition-transform duration-200 group-hover:text-primary"
          style={{ transform: expanded() ? "rotate(90deg)" : "rotate(0deg)" }}
        />
        <div class="flex-1">
          <div class="flex flex-col gap-3 md:flex-row md:items-center md:gap-6">
            <h2 class="text-2xl font-semibold tracking-tight md:text-3xl">
              {props.course.title}
            </h2>
            <CourseProgress
              done={progress().done}
              started={progress().started}
              placedOut={progress().placedOut}
              total={progress().total}
            />
            <OfflineBadge
              state={offline().state}
              cached={offline().cached}
              total={offline().total}
            />
          </div>
          <p class="mt-2 text-base text-foreground-muted">
            {props.course.blurb}
          </p>
        </div>
      </button>

      <div
        class="grid transition-[grid-template-rows,opacity] duration-300 ease-out"
        style={{
          "grid-template-rows": expanded() ? "1fr" : "0fr",
          opacity: expanded() ? 1 : 0,
        }}
        aria-hidden={!expanded()}
      >
        <div class="min-h-0 overflow-hidden pt-6">
          <div
            class="grid grid-cols-1 gap-6"
            classList={{
              "md:grid-cols-2 md:[&>*:last-child:nth-child(odd)]:col-span-2":
                props.course.chapters.length > 1,
            }}
          >
            <For each={props.course.chapters}>
              {(chapter) => (
                <ChapterBox unit={props.course} chapter={chapter} />
              )}
            </For>
          </div>
        </div>
      </div>
    </section>
  );
}

function OfflineBadge(props: {
  state: "none" | "partial" | "all";
  cached: number;
  total: number;
}) {
  return (
    <Show when={props.total > 0 && props.state !== "none"}>
      <span
        class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider"
        classList={{
          "border-diagnostic-success text-diagnostic-success":
            props.state === "all",
          "border-foreground-muted text-foreground-muted":
            props.state === "partial",
        }}
        title={
          props.state === "all"
            ? "All lessons available offline"
            : `${props.cached} / ${props.total} lessons available offline`
        }
      >
        <AiOutlineCloudDownload />
        {props.state === "all" ? "offline" : `${props.cached}/${props.total}`}
      </span>
    </Show>
  );
}

function CourseProgress(props: {
  done: number;
  started: number;
  placedOut: number;
  total: number;
}) {
  const donePct = () =>
    props.total === 0 ? 0 : (props.done / props.total) * 100;
  const startedPct = () =>
    props.total === 0 ? 0 : (props.started / props.total) * 100;
  const placedOutPct = () =>
    props.total === 0 ? 0 : (props.placedOut / props.total) * 100;
  const completed = () =>
    props.total > 0 && props.done + props.placedOut === props.total;
  return (
    <div class="flex w-full align-middle items-center gap-3 md:ml-auto md:w-1/2">
      <div
        class="flex h-2 flex-1 overflow-hidden rounded-full bg-background-offset"
        role="progressbar"
        aria-valuenow={props.done + props.placedOut}
        aria-valuemin="0"
        aria-valuemax={props.total}
      >
        <div
          class="h-full bg-diagnostic-info transition-all"
          style={{ width: `${placedOutPct()}%` }}
        />
        <div
          class="h-full bg-diagnostic-success transition-all"
          style={{ width: `${donePct()}%` }}
        />
        <div
          class="h-full bg-diagnostic-warning transition-all"
          style={{ width: `${startedPct()}%` }}
        />
      </div>
      <span
        class="w-14 shrink-0 whitespace-nowrap text-right font-mono text-sm tabular-nums text-foreground-muted"
        classList={{
          "text-diagnostic-success": completed(),
        }}
      >
        <Show
          when={completed()}
          fallback={
            <>
              {props.done + props.placedOut} / {props.total}
            </>
          }
        >
          Done!
        </Show>
      </span>
    </div>
  );
}

function ChapterBox(props: { unit: IndexedUnit; chapter: IndexedChapter }) {
  return (
    <div
      id={`chapter-${props.chapter.id}`}
      class="relative scroll-mt-20 rounded-lg border border-background-offset p-5"
    >
      <Show when={props.chapter.additionalInfo}>
        {(info) => (
          <div class="absolute right-4 top-4">
            <HoverCard
              content={() => (
                <span class="block text-foreground-muted">{info()}</span>
              )}
            >
              {(ref) => (
                <button
                  ref={ref}
                  type="button"
                  aria-label="More info"
                  class="text-foreground-muted hover:text-primary focus:text-primary focus:outline-none"
                >
                  <AiOutlineInfoCircle class="h-6 w-6" />
                </button>
              )}
            </HoverCard>
          </div>
        )}
      </Show>
      <h3 class="pr-8 text-xs font-semibold uppercase tracking-wider text-foreground-muted">
        {props.chapter.title}
      </h3>
      <p class="mb-5 mt-1 text-sm text-foreground-muted">
        {props.chapter.description}
      </p>
      <ul class="flex flex-col gap-1">
        <For each={props.chapter.lessons}>
          {(lesson) => (
            <LessonRow
              unit={props.unit}
              chapter={props.chapter}
              lesson={lesson}
            />
          )}
        </For>
      </ul>
    </div>
  );
}

function LessonRow(props: {
  unit: IndexedUnit;
  chapter: IndexedChapter;
  lesson: IndexedLesson;
}) {
  const href = () =>
    localizeHref(
      `/units/${props.unit.slug}/${props.chapter.slug}/${props.lesson.slug}`,
    );

  return (
    <li>
      <a
        href={href()}
        class="-mx-2 flex items-center gap-2 rounded px-2 py-1 text-sm transition-colors hover:bg-background-offset"
      >
        <StatusIcon status={props.lesson.status ?? "todo"} />
        <span class="w-10 shrink-0 font-mono text-[10px] uppercase tracking-wider text-foreground-subtle">
          {kindLabel[props.lesson.kind]}
        </span>
        <span class="min-w-0 flex-1 truncate">{props.lesson.title}</span>
        <span
          class={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider ${importanceClass[props.lesson.importance]}`}
        >
          {importanceLabel[props.lesson.importance]}
        </span>
        <span class="min-w-5 shrink-0 text-right font-mono text-xs text-foreground-subtle">
          <Show when={props.lesson.estMinutes != null}>
            {props.lesson.estMinutes}m
          </Show>
        </span>
      </a>
    </li>
  );
}
