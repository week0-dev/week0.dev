import { Switch, Match } from "solid-js";
import { CheckCircleIcon } from "@week0/icons/CheckCircleIcon";

export type LessonStatus = "todo" | "in-progress" | "done" | "placement-passed";

export function StatusIcon(props: { status: LessonStatus; class?: string }) {
  const base = () => `shrink-0 text-base ${props.class ?? ""}`;
  return (
    <Switch>
      <Match when={props.status === "done"}>
        <CheckCircleIcon class={`${base()} text-diagnostic-success`} />
      </Match>
      <Match when={props.status === "placement-passed"}>
        <CheckCircleIcon class={`${base()} text-accent-primary`} />
      </Match>
      <Match when={props.status === "in-progress"}>
        <FilledCircle class={`${base()} text-diagnostic-warning`} />
      </Match>
      <Match when={props.status === "todo"}>
        <OutlinedCircle class={`${base()} text-foreground-subtle`} />
      </Match>
    </Switch>
  );
}

function FilledCircle(props: { class?: string }) {
  return (
    <svg
      width="1em"
      height="1em"
      viewBox="0 0 1024 1024"
      fill="currentColor"
      class={props.class}
      aria-hidden="true"
    >
      <path d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64z" />
    </svg>
  );
}

function OutlinedCircle(props: { class?: string }) {
  return (
    <svg
      width="1em"
      height="1em"
      viewBox="0 0 1024 1024"
      fill="currentColor"
      class={props.class}
      aria-hidden="true"
    >
      <path d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64zm0 820c-205.4 0-372-166.6-372-372s166.6-372 372-372 372 166.6 372 372-166.6 372-372 372z" />
    </svg>
  );
}

export type StatusLabels = Record<LessonStatus, string>;

export const defaultStatusLabels: StatusLabels = {
  done: "Completed",
  "placement-passed": "Passed placement",
  "in-progress": "In progress",
  todo: "Not started",
};

export function statusLabel(
  status: LessonStatus,
  labels: StatusLabels = defaultStatusLabels,
): string {
  return labels[status];
}
