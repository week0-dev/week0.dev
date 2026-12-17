import { createResource, createSignal, For, Show, Suspense } from "solid-js";
import { Link, useNavigate } from "@tanstack/solid-router";
import { content, type IndexedCompletedProject } from "@week0/content";
import { getCompletedProjects } from "~/lib/completedProjects";
import { createUserProject } from "~/server/projects";

export function CompletedProjectsPicker() {
  const navigate = useNavigate();
  const projects = Object.values(
    getCompletedProjects(),
  ) as IndexedCompletedProject[];

  const [cloning, setCloning] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  const cloneAndOpen = async (p: IndexedCompletedProject) => {
    if (cloning()) return;
    setCloning(p.id);
    setError(null);
    try {
      const loaded = await content.loadCompletedProject(p.id);
      const row = await createUserProject({
        data: {
          title: p.title,
          // Reuse starterId column as a weak label so re-opening from
          // "Your projects" can resolve the display title/language back
          // through the same resolver used for real starters.
          starterId: p.id,
          bindingKey: null,
          activeFile: p.activeFile,
          files: { ...loaded.contents },
        },
      });
      // Completed-reference opens into the lean Java editor - none of
      // the completed-projects corpus uses WPILib, so the sim worker's
      // extra bundle fetch would be wasted here.
      navigate({
        to: "/playground/java",
        search: { s: p.id, project: row.id },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clone failed");
      setCloning(null);
    }
  };

  return (
    <div class="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
      <h1 class="text-xl font-semibold tracking-tight">
        Reference completed projects
      </h1>
      <p class="text-xs text-foreground-muted">
        Open a copy to read through or modify. Your edits land in a new project
        under <em>Your projects</em>.
      </p>
      <Show when={error()}>
        <p class="text-xs text-diagnostic-error">{error()}</p>
      </Show>
      <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <For each={projects}>
          {(p) => (
            <CompletedProjectCard
              project={p}
              cloning={cloning() === p.id}
              disabled={cloning() !== null}
              onOpen={() => void cloneAndOpen(p)}
            />
          )}
        </For>
      </ul>
      <Link
        to="/playground"
        class="inline-block text-xs text-foreground-muted hover:text-foreground"
      >
        ← Back to playground
      </Link>
    </div>
  );
}

function CompletedProjectCard(props: {
  project: IndexedCompletedProject;
  cloning: boolean;
  disabled: boolean;
  onOpen: () => void;
}) {
  const [loaded] = createResource(
    () => props.project.id,
    (id) => content.loadCompletedProject(id).catch(() => null),
  );
  const fileCount = () => {
    const l = loaded();
    if (!l) return undefined;
    return Object.keys(l.contents).length;
  };
  return (
    <li>
      <button
        type="button"
        onClick={props.onOpen}
        disabled={props.disabled}
        class="flex w-full flex-col items-start gap-1 rounded border border-background-offset bg-background p-4 text-left transition enabled:hover:border-accent-primary enabled:hover:bg-background-offset disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span class="text-sm font-medium">{props.project.title}</span>
        <span class="text-xs text-foreground-subtle">
          {props.project.blurb}
        </span>
        <Suspense
          fallback={
            <span class="text-[11px] text-foreground-muted">
              {props.project.language}
              <Show when={props.cloning}> · opening…</Show>
            </span>
          }
        >
          <span class="text-[11px] text-foreground-muted">
            {props.project.language}
            <Show when={fileCount() !== undefined}>
              {" "}
              · {fileCount()} file{fileCount() === 1 ? "" : "s"}
            </Show>
            <Show when={props.cloning}> · opening…</Show>
          </span>
        </Suspense>
      </button>
    </li>
  );
}
