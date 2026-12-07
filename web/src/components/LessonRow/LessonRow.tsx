import { Show } from "solid-js";
import { ImportanceBadge, StatusIcon } from "@week0/ui";
import type {
  IndexedChapter,
  IndexedLesson,
  IndexedUnit,
  LessonKind,
} from "~/lib/content";
import { localizeHref } from "~/paraglide/runtime";
import { createLessonRowContextMenu } from "~/components/LessonRowContextMenu/LessonRowContextMenu";

const kindLabel: Record<LessonKind, string> = {
  reading: "Read",
  code: "Code",
  sim: "Sim",
  quiz: "Quiz",
  wire: "Wire",
  simulate: "Sim",
};

export function LessonRow(props: {
  unit: IndexedUnit;
  chapter: IndexedChapter;
  lesson: IndexedLesson;
}) {
  const href = () =>
    localizeHref(
      `/units/${props.unit.slug}/${props.chapter.slug}/${props.lesson.slug}`,
    );
  const lessonId = () =>
    `${props.unit.slug}/${props.chapter.slug}/${props.lesson.slug}`;
  const { onContextMenu, Menu } = createLessonRowContextMenu(href, lessonId);

  return (
    <li>
      <a
        href={href()}
        onContextMenu={onContextMenu}
        class="-mx-2 flex items-center gap-3 rounded px-2 py-1.5 text-base transition-colors hover:bg-background-offset"
      >
        <StatusIcon status={props.lesson.status ?? "todo"} />
        <span class="w-10 shrink-0 font-mono text-[10px] uppercase tracking-wider text-foreground-subtle">
          {kindLabel[props.lesson.kind]}
        </span>
        <span class="min-w-0 flex-1 truncate">{props.lesson.title}</span>
        <Show when={props.lesson.importance !== "essential"}>
          <ImportanceBadge importance={props.lesson.importance} />
        </Show>
        <span class="min-w-6 shrink-0 text-right font-mono text-xs text-foreground-subtle">
          <Show when={props.lesson.estMinutes != null}>
            {props.lesson.estMinutes}m
          </Show>
        </span>
      </a>
      <Menu />
    </li>
  );
}
