import { For, Show, type JSX } from "solid-js";
import { Link } from "@tanstack/solid-router";

export type StartLearningOption = {
  label: JSX.Element;
  /** Unprefixed in-app path. The router basepath prepends the locale. */
  href: string;
  // Optional breadcrumb — when all three are present we render a
  // `unit › chapter › lesson` row below the label so users can see where
  // the option sends them. Spans (not a nested anchor) because the card
  // itself is a <Link> and `<a>` can't nest.
  unitTitle?: string;
  chapterTitle?: string;
  lessonTitle?: string;
};

export type StartLearningColumn = {
  heading: string;
  options: readonly StartLearningOption[];
};

export type StartLearningModalProps = {
  title: string;
  columns: readonly StartLearningColumn[];
  /** Fired before navigation; use to e.g. close the hosting modal. */
  onSelect?: (option: StartLearningOption) => void;
};

export function StartLearningModal(props: StartLearningModalProps) {
  return (
    <div class="flex h-full flex-col gap-6 p-5 md:p-8">
      <h2 class="text-lg font-semibold tracking-tight">{props.title}</h2>
      <div class="grid min-h-0 flex-1 grid-cols-1 gap-5 md:grid-cols-3">
        <For each={props.columns}>
          {(col) => (
            <div class="flex min-h-0 flex-col gap-3">
              <h3 class="text-xs font-medium uppercase tracking-wide text-foreground-subtle">
                {col.heading}
              </h3>
              <div class="flex flex-1 flex-col gap-3">
                <Show
                  when={col.options.length > 0}
                  fallback={
                    <p class="text-xs italic text-foreground-subtle">—</p>
                  }
                >
                  <For each={col.options}>
                    {(option) => (
                      <Link
                        to={option.href}
                        onClick={() => props.onSelect?.(option)}
                        class="flex flex-1 flex-col justify-between gap-3 rounded-md border border-background-offset px-4 py-3 text-sm transition-colors hover:border-accent-primary hover:bg-background-offset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-interactive-focus"
                      >
                        <span>{option.label}</span>
                        <Show
                          when={
                            option.unitTitle &&
                            option.chapterTitle &&
                            option.lessonTitle
                          }
                        >
                          <span class="not-prose inline-flex flex-wrap items-center gap-1.5 text-xs">
                            <span class="text-foreground-muted">
                              {option.unitTitle}
                            </span>
                            <span class="text-foreground-subtle">›</span>
                            <span class="text-foreground-muted">
                              {option.chapterTitle}
                            </span>
                            <span class="text-foreground-subtle">›</span>
                            <span class="font-medium text-accent-primary">
                              {option.lessonTitle}
                            </span>
                          </span>
                        </Show>
                      </Link>
                    )}
                  </For>
                </Show>
              </div>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}
