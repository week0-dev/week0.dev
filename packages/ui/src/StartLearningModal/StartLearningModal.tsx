import { For, Show, type JSX } from "solid-js";

export type StartLearningOption = {
  label: JSX.Element;
  href: string;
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
    <div class="flex flex-col gap-5 p-6">
      <h2 class="text-base font-semibold tracking-tight">{props.title}</h2>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <For each={props.columns}>
          {(col) => (
            <div class="flex flex-col gap-2">
              <h3 class="text-xs font-medium uppercase tracking-wide text-foreground-subtle">
                {col.heading}
              </h3>
              <div class="flex flex-col gap-2">
                <Show
                  when={col.options.length > 0}
                  fallback={
                    <p class="text-xs italic text-foreground-subtle">—</p>
                  }
                >
                  <For each={col.options}>
                    {(option) => (
                      <a
                        href={option.href}
                        onClick={() => props.onSelect?.(option)}
                        class="block rounded-md border border-background-offset px-3 py-2 text-sm transition-colors hover:bg-background-offset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-interactive-focus"
                      >
                        {option.label}
                      </a>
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
