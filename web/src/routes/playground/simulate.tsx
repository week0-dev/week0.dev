// WPILib playground. Same shell as `/playground/java`; the outer
// worker is `createCodeSimWorker`, which pulls the WPILib bundle into
// both teavm-javac (for compile) and ristretto (for runtime
// classload). Cost: ~1.3 MB fetch + ~120 ms init over the lean path.

import { createFileRoute, useNavigate } from "@tanstack/solid-router";
import * as v from "valibot";
import { Show } from "solid-js";
import { TopBar } from "~/components/TopBar/TopBar";
import { PlaygroundShell } from "~/components/PlaygroundShell";
import { createCodeSimWorker } from "~/workers/create-code-sim-worker";

const SearchSchema = v.object({
  s: v.optional(v.string()),
  project: v.optional(v.string()),
});

export const Route = createFileRoute("/playground/simulate")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  component: PlaygroundSimulate,
});

function PlaygroundSimulate() {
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
              variant="simulate"
              createWorker={createCodeSimWorker}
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
