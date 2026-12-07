import { Show } from "solid-js";
import { NavCard, type LessonImportance } from "@week0/ui";

export type LessonNavLink = {
  href: string;
  title: string;
  /** The target lesson's `importance` — rendered as a badge on the card. */
  importance: LessonImportance;
  /** Whether the target lesson is marked `importance: "essential"`. Drives
   * the "skip to next essential" affordance below the next card. */
  essential: boolean;
  /** Whether the target lesson is already finished (`done` or
   * `placement-passed`). Drives the "skip to unread" affordance. */
  completed: boolean;
};

export type LessonNavProps = {
  prev?: LessonNavLink;
  next?: LessonNavLink;
  /** Link to the nearest future essential lesson. Only rendered when the
   * direct `next` exists and is non-essential — otherwise there's nothing
   * to skip past. */
  skip?: LessonNavLink;
  /** Link to the nearest future unread (incomplete) lesson. Only rendered
   * when `next` is already completed. */
  skipUnread?: LessonNavLink;
};

// Empty grid cell that only occupies space once the grid goes two-column,
// so single-column stacks don't gain a phantom row.
function GridSpacer() {
  return <span aria-hidden="true" class="hidden @[600px]:block" />;
}

export function LessonNav(props: LessonNavProps) {
  const showSkipEssential = () =>
    !!props.skip && !!props.next && !props.next.essential;
  const showSkipUnread = () =>
    !!props.skipUnread && !!props.next && props.next.completed;
  return (
    <nav
      aria-label="Lesson navigation"
      class="@container mt-10 w-full border-t border-app-border pt-6"
    >
      <div class="grid gap-3 grid-cols-1 @[600px]:grid-cols-2">
        <Show when={props.prev} fallback={<GridSpacer />}>
          {(prev) => (
            <NavCard
              href={prev().href}
              label="Previous"
              title={prev().title}
              importance={prev().importance}
              direction="prev"
              rel="prev"
            />
          )}
        </Show>
        <Show when={props.next} fallback={<GridSpacer />}>
          {(next) => (
            <NavCard
              href={next().href}
              label="Next"
              title={next().title}
              importance={next().importance}
              direction="next"
              rel="next"
            />
          )}
        </Show>
        <Show when={showSkipUnread() && props.skipUnread}>
          {(skip) => (
            <>
              <GridSpacer />
              <NavCard
                href={skip().href}
                label="Skip to unread"
                title={skip().title}
                importance={skip().importance}
                direction="next"
              />
            </>
          )}
        </Show>
        <Show when={showSkipEssential() && props.skip}>
          {(skip) => (
            <>
              <GridSpacer />
              <NavCard
                href={skip().href}
                label="Skip to next essential"
                title={skip().title}
                importance={skip().importance}
                direction="next"
              />
            </>
          )}
        </Show>
      </div>
    </nav>
  );
}
