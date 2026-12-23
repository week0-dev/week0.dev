import { Show } from "solid-js";
import { ImportanceBadge, StatusIcon } from "@week0/ui";
import type {
  IndexedChapter,
  IndexedLesson,
  IndexedUnit,
  LessonKind,
} from "@week0/content";
import { useLocalizedHref } from "@week0/i18n/hooks";
import { createLessonRowContextMenu } from "~/components/LessonRowContextMenu/LessonRowContextMenu";

const kindVerb: Record<LessonKind, string> = {
  reading: "read",
  code: "code",
  console: "console",
  practice: "practice",
  sim: "simulate",
  quiz: "quiz",
  wire: "wire",
  simulate: "simulate",
};

export function LessonRow(props: {
  unit: IndexedUnit;
  chapter: IndexedChapter;
  lesson: IndexedLesson;
}) {
  const localizeHref = useLocalizedHref();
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
        <span class="min-w-0 flex-1 truncate">{props.lesson.title}</span>
        <Show when={props.lesson.importance !== "essential"}>
          <ImportanceBadge importance={props.lesson.importance} />
        </Show>
        <span class="shrink-0 text-right font-mono text-xs text-foreground-subtle">
          {kindVerb[props.lesson.kind]}
          <Show when={props.lesson.estMinutes != null}>
            {" "}
            <span class="hidden sm:inline">for </span>
            <span class="inline-block w-[4ch] text-right">
              ~{props.lesson.estMinutes}m
            </span>
          </Show>
        </span>
      </a>
      <Menu />
    </li>
  );
}
