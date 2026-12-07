import { For, Show } from "solid-js";
import { Dynamic } from "solid-js/web";
import { AiOutlineInfoCircle } from "solid-icons/ai/AiOutlineInfoCircle";
import { AiOutlineArrowLeft } from "solid-icons/ai/AiOutlineArrowLeft";
import { HoverCard } from "@week0/ui";
import type { IndexedChapter, IndexedUnit } from "~/lib/content";
import {
  CourseProgress,
  computeCourseProgress,
} from "~/components/CourseProgress/CourseProgress";
import { LessonRow } from "~/components/LessonRow/LessonRow";
import { StatusLegend } from "~/components/StatusLegend/StatusLegend";
import { formatDuration } from "~/lib/format-duration";
import { localizeHref } from "~/paraglide/runtime";

export function CourseDetail(props: { unit: IndexedUnit }) {
  const progress = () => computeCourseProgress(props.unit);
  const courseNumber = () => String(props.unit.order).padStart(2, "0");
  return (
    <div class="mx-auto w-full max-w-6xl px-8 py-10">
      <a
        href={localizeHref("/")}
        class="inline-flex items-center gap-1.5 text-xs text-foreground-muted hover:text-primary"
      >
        <AiOutlineArrowLeft class="h-3 w-3" />
        All courses
      </a>
      <header class="mt-4 flex flex-col gap-3">
        <span class="font-mono text-xs uppercase tracking-wider text-foreground-subtle">
          {courseNumber()} / Course
        </span>
        <h1 class="text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
          {props.unit.title}
        </h1>
        <p class="text-foreground-muted">{props.unit.blurb}</p>
        <div class="mt-2 flex flex-col gap-3 md:flex-row md:items-center md:gap-6">
          <div class="flex items-center gap-3 text-sm text-foreground-subtle">
            <span>{props.unit.totals.lessonCount} lessons</span>
            <span aria-hidden="true">·</span>
            <span>{formatDuration(props.unit.totals.estMinutes)}</span>
          </div>
          <CourseProgress {...progress()} />
        </div>
      </header>

      <Show when={props.unit.Preview}>
        {(Preview) => (
          <section class="prose mt-10 max-w-none border-t border-app-border pt-8">
            <Dynamic component={Preview()} />
          </section>
        )}
      </Show>

      <div class="mt-10 border-t border-app-border pt-4">
        <StatusLegend />
      </div>

      <section class="mt-2 flex flex-col">
        <For each={props.unit.chapters}>
          {(chapter) => (
            <ChapterSection unit={props.unit} chapter={chapter} />
          )}
        </For>
      </section>
    </div>
  );
}

function ChapterSection(props: {
  unit: IndexedUnit;
  chapter: IndexedChapter;
}) {
  return (
    <div
      id={`chapter-${props.chapter.id}`}
      class="relative grid scroll-mt-20 grid-cols-1 gap-6 border-t border-app-border py-6 md:grid-cols-[16rem_1fr] md:gap-10"
    >
      <div class="relative md:pr-10">
        <Show when={props.chapter.additionalInfo}>
          {(info) => (
            <div class="absolute right-0 top-0 md:right-4">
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
                    <AiOutlineInfoCircle class="h-5 w-5" />
                  </button>
                )}
              </HoverCard>
            </div>
          )}
        </Show>
        <h2 class="pr-8 text-lg font-semibold tracking-tight">
          {props.chapter.title}
        </h2>
        <p class="mt-2 text-sm text-foreground-muted">
          {props.chapter.description}
        </p>
      </div>
      <ul class="flex flex-col md:border-l md:border-app-border md:pl-10">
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
