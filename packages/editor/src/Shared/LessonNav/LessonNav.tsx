import { Show } from "solid-js";
import { AiOutlineArrowLeft } from "solid-icons/ai/AiOutlineArrowLeft";
import { AiOutlineArrowRight } from "solid-icons/ai/AiOutlineArrowRight";

export type LessonNavLink = {
  href: string;
  title: string;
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

export function LessonNav(props: LessonNavProps) {
  const showSkipEssential = () =>
    !!props.skip && !!props.next && !props.next.essential;
  const showSkipUnread = () =>
    !!props.skipUnread && !!props.next && props.next.completed;
  return (
    <nav
      aria-label="Lesson navigation"
      class="@container mt-10 flex w-full flex-col gap-3 border-t border-app-border pt-6"
    >
      <div class="flex w-full flex-col items-stretch justify-between gap-3 @sm:flex-row">
        <Show
          when={props.prev}
          fallback={<span class="flex-1" aria-hidden="true" />}
        >
          {(prev) => (
            <a
              href={prev().href}
              rel="prev"
              class="group flex flex-1 items-center gap-3 rounded border border-app-border px-4 py-3 text-left hover:bg-background-offset"
            >
              <AiOutlineArrowLeft class="shrink-0 text-base text-foreground-muted group-hover:text-foreground" />
              <span class="min-w-0 flex-1">
                <span class="block font-mono text-[10px] uppercase tracking-widest text-foreground-muted">
                  Previous
                </span>
                <span class="block truncate text-sm font-medium">
                  {prev().title}
                </span>
              </span>
            </a>
          )}
        </Show>
        <Show
          when={props.next}
          fallback={<span class="flex-1" aria-hidden="true" />}
        >
          {(next) => (
            <a
              href={next().href}
              rel="next"
              class="group flex flex-1 items-center justify-end gap-3 rounded border border-app-border px-4 py-3 text-right hover:bg-background-offset"
            >
              <span class="min-w-0 flex-1">
                <span class="block font-mono text-[10px] uppercase tracking-widest text-foreground-muted">
                  Next
                </span>
                <span class="block truncate text-sm font-medium">
                  {next().title}
                </span>
              </span>
              <AiOutlineArrowRight class="shrink-0 text-base text-foreground-muted group-hover:text-foreground" />
            </a>
          )}
        </Show>
      </div>
      <Show when={showSkipUnread() && props.skipUnread}>
        {(skip) => (
          <a
            href={skip().href}
            class="group flex items-center justify-end gap-3 rounded border border-app-border px-4 py-3 text-right hover:bg-background-offset @sm:w-1/2 @sm:self-end"
          >
            <span class="min-w-0 flex-1">
              <span class="block font-mono text-[10px] uppercase tracking-widest text-foreground-muted">
                Skip to unread
              </span>
              <span class="block truncate text-sm font-medium">
                {skip().title}
              </span>
            </span>
            <AiOutlineArrowRight class="shrink-0 text-base text-foreground-muted group-hover:text-foreground" />
          </a>
        )}
      </Show>
      <Show when={showSkipEssential() && props.skip}>
        {(skip) => (
          <a
            href={skip().href}
            class="group flex items-center justify-end gap-3 rounded border border-app-border px-4 py-3 text-right hover:bg-background-offset @sm:w-1/2 @sm:self-end"
          >
            <span class="min-w-0 flex-1">
              <span class="block font-mono text-[10px] uppercase tracking-widest text-foreground-muted">
                Skip to next essential
              </span>
              <span class="block truncate text-sm font-medium">
                {skip().title}
              </span>
            </span>
            <AiOutlineArrowRight class="shrink-0 text-base text-foreground-muted group-hover:text-foreground" />
          </a>
        )}
      </Show>
    </nav>
  );
}
