import { For, Show, createMemo } from "solid-js";
import { Dynamic } from "solid-js/web";
import { AiOutlineInfoCircle } from "solid-icons/ai/AiOutlineInfoCircle";
import { AiOutlineArrowLeft } from "solid-icons/ai/AiOutlineArrowLeft";
import { HoverCard } from "@week0/ui";
import { InlineMarkdown } from "@week0/content/components/InlineMarkdown";
import type {
  IndexedChapter,
  IndexedUnit,
  UnitSectionDef,
} from "~/lib/content";
import { computeCourseProgress } from "~/components/CourseProgress/CourseProgress";
import { LessonRow } from "~/components/LessonRow/LessonRow";
import { StatusLegend } from "~/components/StatusLegend/StatusLegend";
import { formatDuration } from "~/lib/format-duration";
import { localizeHref } from "~/paraglide/runtime";

export function CourseDetail(props: { unit: IndexedUnit }) {
  const progress = () => computeCourseProgress(props.unit);
  const courseNumber = () => String(props.unit.order).padStart(2, "0");
  const sectionByChapter = createMemo(() => {
    const m = new Map<string, UnitSectionDef>();
    for (const s of props.unit.sections) m.set(s.beforeChapter, s);
    return m;
  });
  const doneCount = () => progress().done + progress().placedOut;
  return (
    <div class="mx-auto w-full max-w-6xl px-8 pt-6">
      <a
        href={localizeHref("/")}
        class="inline-flex items-center gap-1.5 text-xs text-foreground-muted hover:text-primary"
      >
        <AiOutlineArrowLeft class="h-3 w-3" />
        All courses
      </a>
      <header class="mt-3 flex flex-col gap-2">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs uppercase tracking-wider text-foreground-subtle">
          <span>Course {courseNumber()}</span>
          <span aria-hidden="true">·</span>
          <span>{props.unit.totals.lessonCount} lessons</span>
          <Show when={props.unit.totals.estMinutes !== undefined}>
            <span aria-hidden="true">·</span>
            <span>{formatDuration(props.unit.totals.estMinutes)}</span>
          </Show>
          <Show when={doneCount() > 0}>
            <span aria-hidden="true">·</span>
            <span>
              {doneCount()}/{progress().total} done
            </span>
          </Show>
        </div>
        <h1 class="text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
          {props.unit.title}
        </h1>
        <p class="max-w-3xl text-foreground-muted">{props.unit.blurb}</p>
      </header>

      <Show when={props.unit.Preview}>
        {(Preview) => (
          <section class="prose mt-6 max-w-3xl">
            <Dynamic component={Preview()} />
          </section>
        )}
      </Show>

      <div class="mt-8 border-t border-app-border pt-4">
        <StatusLegend />
      </div>

      <section class="mt-2 flex flex-col">
        <For each={props.unit.chapters}>
          {(chapter) => (
            <>
              <Show when={sectionByChapter().get(chapter.id)}>
                {(section) => <SectionHeader section={section()} />}
              </Show>
              <ChapterSection unit={props.unit} chapter={chapter} />
            </>
          )}
        </For>
      </section>
    </div>
  );
}

const tintForeground: Record<NonNullable<UnitSectionDef["tint"]>, string> = {
  primary: "text-accent-primary",
  danger: "text-accent-danger",
  success: "text-diagnostic-success",
  info: "text-diagnostic-info",
  warning: "text-diagnostic-warning",
};
const tintBackground: Record<NonNullable<UnitSectionDef["tint"]>, string> = {
  primary: "bg-accent-primary",
  danger: "bg-accent-danger",
  success: "bg-diagnostic-success",
  info: "bg-diagnostic-info",
  warning: "bg-diagnostic-warning",
};

function SectionHeader(props: { section: UnitSectionDef }) {
  const fg = () =>
    props.section.tint
      ? tintForeground[props.section.tint]
      : "text-foreground-subtle";
  const bg = () =>
    props.section.tint ? tintBackground[props.section.tint] : "bg-app-border";
  return (
    <div class="mt-24 flex flex-col items-center gap-5 pb-12 first:mt-12">
      <div class={`h-1 w-20 rounded-full ${bg()}`} aria-hidden="true" />
      <h2
        class={`text-center text-5xl font-semibold tracking-tight md:text-6xl ${fg()}`}
      >
        <InlineMarkdown>{props.section.title}</InlineMarkdown>
      </h2>
      <Show when={props.section.description}>
        {(desc) => (
          <p class="max-w-xl text-center text-base leading-relaxed text-foreground-muted">
            <InlineMarkdown>{desc()}</InlineMarkdown>
          </p>
        )}
      </Show>
      <Show when={props.section.body}>
        {(Body) => (
          <div class="prose mt-2 max-w-none">
            <Dynamic component={Body()} />
          </div>
        )}
      </Show>
    </div>
  );
}

function ChapterSection(props: { unit: IndexedUnit; chapter: IndexedChapter }) {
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
