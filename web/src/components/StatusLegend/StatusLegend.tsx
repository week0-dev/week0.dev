import { For } from "solid-js";
import {
  Info,
  StatusIcon,
  statusLabel,
  type StatusLabels,
} from "@week0/ui";
import type { LessonStatus } from "~/lib/content";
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

export function StatusLegend() {
  return (
    <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-foreground-muted">
      <ul class="flex flex-wrap items-center gap-x-5 gap-y-1">
        <For each={legendOrder}>
          {(status) => (
            <li class="flex items-center gap-1.5">
              <StatusIcon status={status} />
              <span>{statusLabel(status, localizedStatusLabels())}</span>
            </li>
          )}
        </For>
      </ul>
      <Info size="inline">{m.lesson_legend_right_click_hint()}</Info>
    </div>
  );
}
