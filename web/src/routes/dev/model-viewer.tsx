import { createFileRoute } from "@tanstack/solid-router";
import { Show } from "solid-js";
import { ModelVisualizer } from "@week0/3d-visualizations";
import { useSession } from "@week0/db";
import { TopBar } from "~/components/TopBar/TopBar";
import { getBundleProvider } from "~/lib/client/bundle-provider";

export const Route = createFileRoute("/dev/model-viewer")({
  component: ModelViewerDev,
});

function ModelViewerDev() {
  const session = useSession();
  const provider = getBundleProvider();

  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-4xl px-6 pt-12 space-y-6">
        <header class="space-y-1">
          <h1 class="text-3xl font-semibold tracking-tight">Model viewer</h1>
          <p class="text-sm text-foreground-muted">
            Loads <code>Shared.glb</code> from the <code>models</code> bundle
            channel (regenerate with{" "}
            <code>pnpm --filter @week0/models build</code>). Drag to orbit,
            scroll to zoom.
          </p>
        </header>
        <Show
          when={session()?.isAdmin}
          fallback={
            <p class="text-sm text-foreground-muted">
              Dev-only. Email contact@kennan.dev for access.
            </p>
          }
        >
          <ModelVisualizer
            src={provider.urlSync("models", "Shared.glb")}
            class="h-[70vh] w-full rounded border border-background-offset bg-background-offset"
          />
        </Show>
      </main>
    </>
  );
}
