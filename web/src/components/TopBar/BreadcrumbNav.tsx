import { createEffect, createSignal, For, Show, type JSX } from "solid-js";
import { Link } from "@tanstack/solid-router";
import { DownIcon } from "@week0/icons/DownIcon";
import type {
  ContentIndex,
  IndexedChapter,
  IndexedLesson,
  IndexedUnit,
  LessonStatus,
} from "@week0/content";
import { useShowContributing } from "@week0/db";
import { useModal } from "@week0/ui";
import { StatusIcon, statusLabel, type StatusLabels } from "@week0/ui";
import { createLessonRowContextMenu } from "~/components/LessonRowContextMenu/LessonRowContextMenu";
import { useLocalizedHref } from "@week0/i18n/hooks";
import { m } from "@week0/i18n/messages";

const breadcrumbStatusLabels = (): StatusLabels => ({
  todo: m.lesson_status_todo(),
  "in-progress": m.lesson_status_in_progress(),
  done: m.lesson_status_done(),
  "placement-passed": m.lesson_status_placement_passed(),
});

export type BreadcrumbCrumbs = {
  index: ContentIndex;
  unit: IndexedUnit;
  chapter: IndexedChapter;
  lesson: IndexedLesson;
};

export function BreadcrumbNav(props: { crumbs: BreadcrumbCrumbs }) {
  const modal = useModal();

  const openPanel = () => {
    modal.toggle(
      () => <BreadcrumbPanel crumbs={props.crumbs} onNavigate={modal.close} />,
      {
        variant: "modal",
        size: "full",
        anchor: "center",
      },
    );
  };

  return (
    <button
      type="button"
      onClick={openPanel}
      aria-expanded={modal.isOpen()}
      class="flex items-center gap-1.5 rounded-md border border-app-border px-2.5 py-1 text-xs hover:bg-background-offset"
    >
      <span class="text-foreground-muted">{props.crumbs.unit.title}</span>
      <span class="text-foreground-subtle">›</span>
      <span class="text-foreground-muted">{props.crumbs.chapter.title}</span>
      <span class="text-foreground-subtle">›</span>
      <span class="font-medium">{props.crumbs.lesson.title}</span>
      <DownIcon class="text-xs text-foreground-subtle" />
    </button>
  );
}

export function BreadcrumbPanel(props: {
  crumbs: BreadcrumbCrumbs;
  onNavigate: () => void;
}) {
  const localizeHref = useLocalizedHref();
  // Active column selections tracked by slug so they survive loader
  // invalidations - resolving to the fresh IndexedUnit / IndexedChapter
  // from `props.crumbs.index` each read is what lets the right-click
  // "mark completed / not started" actions repaint the row's status badge
  // without closing the modal first.
  const [activeUnitSlug, setActiveUnitSlug] = createSignal<string>(
    props.crumbs.unit.slug,
  );
  const [activeChapterSlug, setActiveChapterSlug] = createSignal<string>(
    props.crumbs.chapter.slug,
  );
  const showContributing = useShowContributing();
  // Hide `hidden: true` units (currently just Contributing) from the panel
  // unless the user has opted in. If they're currently viewing a hidden unit
  // the lesson route auto-flips the setting on, so the current unit stays
  // visible either way.
  const visibleUnits = (): IndexedUnit[] =>
    showContributing()
      ? props.crumbs.index.units
      : props.crumbs.index.units.filter((u) => !u.hidden);
  const activeUnit = (): IndexedUnit =>
    visibleUnits().find((u) => u.slug === activeUnitSlug()) ??
    visibleUnits().find((u) => u.slug === props.crumbs.unit.slug) ??
    props.crumbs.unit;
  const activeChapter = (): IndexedChapter =>
    activeUnit().chapters.find((c) => c.slug === activeChapterSlug()) ??
    activeUnit().chapters[0] ??
    props.crumbs.chapter;

  return (
    <div class="grid grid-cols-1 overflow-y-auto h-full md:grid-cols-3 md:grid-rows-1 md:overflow-y-visible">
      <Column
        title="Unit"
        class="border-b border-app-border md:border-b-0 md:border-r"
      >
        <For each={visibleUnits()}>
          {(unit) => (
            <ColumnRow
              label={unit.title}
              selected={activeUnit().slug === unit.slug}
              current={props.crumbs.unit.slug === unit.slug}
              progress={unitProgress(unit)}
              onSelect={() => {
                setActiveUnitSlug(unit.slug);
                setActiveChapterSlug(unit.chapters[0]?.slug ?? "");
              }}
            />
          )}
        </For>
      </Column>
      <Column
        title="Chapter"
        class="border-b border-app-border md:border-b-0 md:border-r"
      >
        <For each={activeUnit().chapters}>
          {(chapter) => (
            <ColumnRow
              label={chapter.title}
              selected={activeChapter().slug === chapter.slug}
              current={
                props.crumbs.unit.slug === activeUnit().slug &&
                props.crumbs.chapter.slug === chapter.slug
              }
              progress={chapterProgress(chapter)}
              onSelect={() => setActiveChapterSlug(chapter.slug)}
            />
          )}
        </For>
      </Column>
      <Column title="Lesson">
        <For each={activeChapter().lessons}>
          {(lesson) => (
            <ColumnRow
              label={lesson.title}
              selected={
                props.crumbs.unit.slug === activeUnit().slug &&
                props.crumbs.chapter.slug === activeChapter().slug &&
                props.crumbs.lesson.slug === lesson.slug
              }
              current={
                props.crumbs.unit.slug === activeUnit().slug &&
                props.crumbs.chapter.slug === activeChapter().slug &&
                props.crumbs.lesson.slug === lesson.slug
              }
              progress={lessonProgress(lesson.status)}
              to={`/units/${activeUnit().slug}/${activeChapter().slug}/${lesson.slug}`}
              href={localizeHref(
                `/units/${activeUnit().slug}/${activeChapter().slug}/${lesson.slug}`,
              )}
              lessonId={`${activeUnit().slug}/${activeChapter().slug}/${lesson.slug}`}
              onSelect={props.onNavigate}
            />
          )}
        </For>
      </Column>
    </div>
  );
}

function Column(props: {
  title: string;
  class?: string;
  children: JSX.Element;
}) {
  return (
    <div class={`flex flex-col md:min-h-0 ${props.class ?? ""}`}>
      <div class="border-b border-app-border bg-background px-4 py-2 font-mono text-xs uppercase tracking-widest text-foreground-subtle">
        {props.title}
      </div>
      <div class="py-1 md:min-h-0 md:flex-1 md:overflow-y-auto">
        {props.children}
      </div>
    </div>
  );
}

type ProgressInfo =
  | { kind: "ratio"; done: number; total: number }
  | { kind: "status"; status: LessonStatus };

function ColumnRow(props: {
  label: string;
  selected: boolean;
  current: boolean;
  progress: ProgressInfo;
  /** Unprefixed in-app path for client-side nav via `<Link>`. */
  to?: string;
  /** Locale-prefixed absolute path used by the right-click context menu
   * (new tab, copy link) - those branches need the real URL. */
  href?: string;
  lessonId?: string;
  onSelect: () => void;
}) {
  let rowRef: HTMLElement | undefined;
  const { onContextMenu, Menu } = createLessonRowContextMenu(
    () => props.href,
    () => props.lessonId,
    () => props.to,
  );

  const base =
    "flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm";
  const stateClass = () =>
    props.selected ? "bg-background-offset" : "hover:bg-background-offset";

  createEffect(() => {
    if (!props.selected || !rowRef) return;
    const viewport = rowRef.parentElement;
    if (!viewport) return;
    viewport.scrollTop =
      rowRef.offsetTop - viewport.clientHeight / 2 + rowRef.clientHeight / 2;
  });

  const inner = (
    <>
      <span class="flex items-center gap-2 truncate">
        <Show when={props.current}>
          <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
        </Show>
        <span class="truncate">{props.label}</span>
      </span>
      <ProgressBadge progress={props.progress} />
    </>
  );

  if (props.to) {
    return (
      <>
        <Link
          ref={(el) => (rowRef = el)}
          to={props.to}
          onClick={props.onSelect}
          onContextMenu={onContextMenu}
          class={`${base} ${stateClass()}`}
        >
          {inner}
        </Link>
        <Menu />
      </>
    );
  }
  return (
    <button
      ref={(el) => (rowRef = el)}
      type="button"
      onClick={props.onSelect}
      class={`${base} ${stateClass()}`}
    >
      {inner}
    </button>
  );
}

function ProgressBadge(props: { progress: ProgressInfo }) {
  return (
    <Show
      when={props.progress.kind === "ratio"}
      fallback={<StatusDot status={(props.progress as any).status} />}
    >
      <RatioBar
        done={(props.progress as any).done}
        total={(props.progress as any).total}
      />
    </Show>
  );
}

function RatioBar(props: { done: number; total: number }) {
  const pct = () => (props.total === 0 ? 0 : (props.done / props.total) * 100);
  return (
    <span class="flex shrink-0 items-center gap-2">
      <span class="h-1.5 w-16 overflow-hidden rounded-full bg-background-offset">
        <span
          class="block h-full bg-diagnostic-success"
          style={{ width: `${pct()}%` }}
        />
      </span>
      <span class="w-10 text-right font-mono text-xs text-foreground-subtle">
        {props.done}/{props.total}
      </span>
    </span>
  );
}

function StatusDot(props: { status: LessonStatus }) {
  return (
    <span
      class="flex shrink-0 items-center gap-2 font-mono text-xs text-foreground-subtle"
      aria-label={statusLabel(props.status, breadcrumbStatusLabels())}
      title={statusLabel(props.status, breadcrumbStatusLabels())}
    >
      <StatusIcon status={props.status} />
    </span>
  );
}

function unitProgress(unit: IndexedUnit): ProgressInfo {
  let done = 0;
  let total = 0;
  for (const chapter of unit.chapters) {
    for (const lesson of chapter.lessons) {
      total++;
      if (isDone(lesson.status)) done++;
    }
  }
  return { kind: "ratio", done, total };
}

function chapterProgress(chapter: IndexedChapter): ProgressInfo {
  let done = 0;
  for (const lesson of chapter.lessons) {
    if (isDone(lesson.status)) done++;
  }
  return { kind: "ratio", done, total: chapter.lessons.length };
}

function lessonProgress(status: LessonStatus | undefined): ProgressInfo {
  return { kind: "status", status: status ?? "todo" };
}

function isDone(status: LessonStatus | undefined): boolean {
  return status === "done" || status === "placement-passed";
}
