// Lean Java playground. Same shell as `/playground/simulate`; differs
// only in the outer worker — `createCodeRunnerWorker` doesn't fetch the
// WPILib bundle, so cold sessions start faster.

import { createFileRoute, useNavigate } from "@tanstack/solid-router";
import * as v from "valibot";
import { Show } from "solid-js";
import { TopBar } from "~/components/TopBar/TopBar";
import { PlaygroundShell } from "~/components/PlaygroundShell";
import { createCodeRunnerWorker } from "~/workers/create-code-runner-worker";

const SearchSchema = v.object({
  s: v.optional(v.string()),
  project: v.optional(v.string()),
});

export const Route = createFileRoute("/playground/java")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  component: PlaygroundJava,
});

function PlaygroundJava() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  return (
    <div class="grid h-screen grid-rows-[auto_1fr]">
      <TopBar />
      <main class="min-h-0">
        <Show
          when={search().s}
          fallback={
            <div class="mx-auto max-w-2xl px-6 py-16 text-center">
              <p class="text-sm text-foreground-muted">
                No starter selected.
              </p>
              <button
                type="button"
                onClick={() => navigate({ to: "/playground" })}
                class="mt-4 rounded border border-background-offset px-4 py-2 text-sm hover:bg-background-offset"
              >
                Pick a starter
              </button>
            </div>
          }
        >
          {(starterId) => (
            <PlaygroundShell
              variant="java"
              createWorker={createCodeRunnerWorker}
              starterId={starterId()}
              projectId={search().project ?? null}
              navigate={navigate}
            />
          )}
        </Show>
      </main>
    </div>
  );
}
