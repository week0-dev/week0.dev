import { Show } from "solid-js";
import { Dynamic } from "solid-js/web";
import { CloudDownloadIcon } from "@week0/icons/CloudDownloadIcon";
import { ArrowRightIcon } from "@week0/icons/ArrowRightIcon";
import type { IndexedUnit } from "@week0/content";
import { useLocale, useLocalizedHref } from "@week0/i18n/hooks";
import { createUnitDownloadedStatus } from "~/offline/hooks";
import {
  CourseProgress,
  computeCourseProgress,
} from "~/components/CourseProgress/CourseProgress";
import { formatDuration } from "@week0/utils";

export function UnitCard(props: { course: IndexedUnit }) {
  const locale = useLocale();
  const offline = createUnitDownloadedStatus(() => props.course.slug, locale);
  const localizeHref = useLocalizedHref();
  const progress = () => computeCourseProgress(props.course);
  const href = () => localizeHref(`/units/${props.course.slug}`);

  return (
    <article class="grid grid-cols-1 gap-6 border-t border-app-border py-8 md:grid-cols-[16rem_1fr] md:gap-10">
      <div class="md:pr-10">
        <OfflineBadge
          state={offline().state}
          cached={offline().cached}
          total={offline().total}
        />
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
        <div class="text-foreground-muted">
          <Dynamic component={props.course.Blurb} />
        </div>
        <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 md:justify-start">
          <a
            href={href()}
            class="order-2 inline-flex items-center gap-1.5 rounded border border-app-border px-3 py-1 text-sm text-primary hover:bg-background-offset md:order-none"
          >
            Open unit
            <ArrowRightIcon class="h-3 w-3" />
          </a>
          <div class="order-1 text-sm text-foreground-subtle md:order-none">
            {props.course.totals.lessonCount} lessons that take{" "}
            {formatDuration(props.course.totals.estMinutes)}
          </div>
          <div class="order-3 w-full md:ml-auto md:w-auto md:min-w-[14rem] md:flex-1">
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
        <CloudDownloadIcon />
        {props.state === "all" ? "offline" : `${props.cached}/${props.total}`}
      </span>
    </Show>
  );
}
