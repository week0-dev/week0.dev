import { Show } from "solid-js";
import { AiOutlineCloudDownload } from "solid-icons/ai/AiOutlineCloudDownload";
import { AiOutlineArrowRight } from "solid-icons/ai/AiOutlineArrowRight";
import type { IndexedUnit } from "~/lib/content";
import { localizeHref } from "~/paraglide/runtime";
import { createUnitDownloadedStatus } from "~/offline/status";
import {
  CourseProgress,
  computeCourseProgress,
} from "~/components/CourseProgress/CourseProgress";
import { formatDuration } from "~/lib/format-duration";

export function CourseCard(props: { course: IndexedUnit }) {
  const offline = createUnitDownloadedStatus(() => props.course.slug);
  const progress = () => computeCourseProgress(props.course);
  const courseNumber = () => String(props.course.order).padStart(2, "0");
  const href = () => localizeHref(`/units/${props.course.slug}`);

  return (
    <article class="grid grid-cols-1 gap-6 border-t border-app-border py-8 md:grid-cols-[16rem_1fr] md:gap-10">
      <div class="md:pr-10">
        <div class="flex items-baseline gap-3">
          <span class="font-mono text-xs uppercase tracking-wider text-foreground-subtle">
            {courseNumber()} / Course
          </span>
          <OfflineBadge
            state={offline().state}
            cached={offline().cached}
            total={offline().total}
          />
        </div>
        <h2 class="mt-2 text-xl font-semibold tracking-tight">
          <a
            href={href()}
            class="text-primary hover:text-accent-primary focus:outline-none"
          >
            {props.course.title}
          </a>
        </h2>
      </div>
      <div class="flex flex-col gap-4 md:border-l md:border-app-border md:pl-10">
        <p class="text-foreground-muted">{props.course.blurb}</p>
        <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
          <a
            href={href()}
            class="inline-flex items-center gap-1.5 rounded border border-app-border px-3 py-1 text-sm text-primary hover:bg-background-offset"
          >
            Open course
            <AiOutlineArrowRight class="h-3 w-3" />
          </a>
          <div class="flex items-center gap-3 text-sm text-foreground-subtle">
            <span>{props.course.totals.lessonCount} lessons</span>
            <span aria-hidden="true">·</span>
            <span>{formatDuration(props.course.totals.estMinutes)}</span>
          </div>
          <div class="ml-auto min-w-[14rem] flex-1">
            <CourseProgress {...progress()} />
          </div>
        </div>
      </div>
    </article>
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
