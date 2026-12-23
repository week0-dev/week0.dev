import { createFileRoute } from "@tanstack/solid-router";
import { createResource, Match, Show, Switch } from "solid-js";
import { BundlesPanel } from "@week0/bundling/dev-panel";
import { useSession } from "@week0/db";
import { TopBar } from "~/components/TopBar/TopBar";
import { listBundles } from "~/server/handlers/admin/bundles";

export const Route = createFileRoute("/dev/bundles")({
  component: DevBundles,
});

function DevBundles() {
  const session = useSession();
  const [inv, { refetch }] = createResource(() => listBundles());

  return (
    <div class="grid h-dvh grid-rows-[auto_1fr]">
      <TopBar />
      <Show
        when={session()?.isAdmin}
        fallback={
          <div class="flex items-center justify-center">
            <p class="text-sm text-foreground-muted">Admin only.</p>
          </div>
        }
      >
        <Switch>
          <Match when={inv.error}>
            <p class="p-6 text-sm text-accent-danger">
              Failed to load: {String(inv.error)}
            </p>
          </Match>
          <Match when={inv.loading}>
            <p class="p-6 text-sm text-foreground-muted">Loading…</p>
          </Match>
          <Match when={inv()}>
            <Show when={inv()}>
              {(data) => (
                <BundlesPanel inventory={data()} onRefresh={() => refetch()} />
              )}
            </Show>
          </Match>
        </Switch>
      </Show>
    </div>
  );
}
