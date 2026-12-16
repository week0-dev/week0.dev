import { Show } from "solid-js";
import { HoverCard } from "@week0/ui";
import type { IndexedUnit } from "@week0/content";

export type CourseProgressCounts = {
  done: number;
  started: number;
  placedOut: number;
  total: number;
};

export function computeCourseProgress(
  course: IndexedUnit,
): CourseProgressCounts {
  const lessons = course.chapters.flatMap((c) => c.lessons);
  return {
    done: lessons.filter((l) => l.status === "done").length,
    started: lessons.filter((l) => l.status === "in-progress").length,
    placedOut: lessons.filter((l) => l.status === "placement-passed").length,
    total: lessons.length,
  };
}

export function CourseProgress(props: CourseProgressCounts) {
  const donePct = () =>
    props.total === 0 ? 0 : (props.done / props.total) * 100;
  const startedPct = () =>
    props.total === 0 ? 0 : (props.started / props.total) * 100;
  const placedOutPct = () =>
    props.total === 0 ? 0 : (props.placedOut / props.total) * 100;
  const notStarted = () =>
    Math.max(0, props.total - props.done - props.started - props.placedOut);
  const completed = () =>
    props.total > 0 && props.done + props.placedOut === props.total;
  return (
    <div class="flex w-full align-middle items-center gap-3 md:ml-auto md:w-1/2">
      <div
        class="flex h-2 flex-1 overflow-hidden rounded-full bg-background-offset"
        role="progressbar"
        aria-label="Unit progress"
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
      <HoverCard
        content={() => (
          <div class="flex flex-col gap-0.5 text-xs">
            <Show when={props.placedOut > 0}>
              <div>
                <span class="font-mono tabular-nums">{props.placedOut}</span>{" "}
                <span class="text-foreground-muted">Lessons placed out</span>
              </div>
            </Show>
            <div>
              <span class="font-mono tabular-nums">{props.done}</span>{" "}
              <span class="text-foreground-muted">Lessons completed</span>
            </div>
            <div>
              <span class="font-mono tabular-nums">{props.started}</span>{" "}
              <span class="text-foreground-muted">Lessons in-progress</span>
            </div>
            <div>
              <span class="font-mono tabular-nums">{notStarted()}</span>{" "}
              <span class="text-foreground-muted">Lessons not started</span>
            </div>
          </div>
        )}
      >
        {(ref) => (
          <span
            ref={ref}
            class="w-14 shrink-0 whitespace-nowrap text-right font-mono text-sm tabular-nums text-foreground-muted cursor-help"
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
        )}
      </HoverCard>
    </div>
  );
}
