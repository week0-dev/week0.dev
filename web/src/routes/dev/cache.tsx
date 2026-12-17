import { createFileRoute } from "@tanstack/solid-router";
import { Show } from "solid-js";
import { CachePanel } from "@week0/offline/dev-panel";
import { useSession } from "@week0/db";
import { TopBar } from "~/components/TopBar/TopBar";

export const Route = createFileRoute("/dev/cache")({
  component: DevCache,
});

function DevCache() {
  const session = useSession();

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
        <CachePanel />
      </Show>
    </div>
  );
}
