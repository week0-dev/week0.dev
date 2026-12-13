import { For, Show, createMemo } from "solid-js";
import { Dynamic } from "solid-js/web";
import { InfoCircleIcon } from "@week0/icons/InfoCircleIcon";
import { HoverCard } from "@week0/ui";
import { InlineMarkdown } from "@week0/content/components/InlineMarkdown";
import type {
  IndexedChapter,
  IndexedUnit,
  UnitSectionDef,
} from "~/lib/content";
import { LessonRow } from "~/components/LessonRow/LessonRow";
import { StatusLegend } from "~/components/StatusLegend/StatusLegend";
import { formatDuration } from "~/lib/format-duration";

export function CourseDetail(props: { unit: IndexedUnit }) {
  const sectionByChapter = createMemo(() => {
    const m = new Map<string, UnitSectionDef>();
    for (const s of props.unit.sections) m.set(s.beforeChapter, s);
    return m;
  });
  return (
    <div class="mx-auto w-full max-w-6xl px-8 pt-6">
      <header class="flex flex-col gap-2">
        <h1 class="text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
          {props.unit.title}
        </h1>
      </header>

      <Show when={props.unit.Preview}>
        {(Preview) => (
          <section class="prose mt-2 max-w-3xl">
            <Dynamic component={Preview()} />
          </section>
        )}
      </Show>
      <p class="mt-4 max-w-3xl text-sm text-foreground-subtle">
        This course has {props.unit.totals.lessonCount} lessons
        <Show when={props.unit.totals.estMinutes !== undefined}>
          {" "}
          that take {formatDuration(props.unit.totals.estMinutes)} total
        </Show>
        .
      </p>

      <div class="mt-3 border-t border-app-border pt-4">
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

function SectionHeader(props: { section: UnitSectionDef }) {
  const fg = () =>
    props.section.tint
      ? tintForeground[props.section.tint]
      : "text-foreground-subtle";
  return (
    <div class="grid grid-cols-1 gap-6 border-t border-app-border py-6 md:grid-cols-[16rem_1fr] md:gap-10">
      <div class="md:pr-10">
        <h2 class={`text-2xl font-semibold tracking-tight md:text-3xl ${fg()}`}>
          <InlineMarkdown>{props.section.title}</InlineMarkdown>
        </h2>
      </div>
      <div class="flex flex-col justify-end md:border-l md:border-app-border md:pl-10">
        <Show when={props.section.description}>
          {(desc) => (
            <p class="text-base leading-relaxed text-foreground-muted">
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
                    <InfoCircleIcon class="h-5 w-5" />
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
