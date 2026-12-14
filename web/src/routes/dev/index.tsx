import { createFileRoute } from "@tanstack/solid-router";
import { Show } from "solid-js";
import { useSession } from "@week0/db";
import { TopBar } from "~/components/TopBar/TopBar";
import { localizeHref } from "~/paraglide/runtime";

export const Route = createFileRoute("/dev/")({
  component: DevIndex,
});

function DevIndex() {
  const session = useSession();

  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-2xl px-6 pt-12 space-y-8">
        <h1 class="text-3xl font-semibold tracking-tight">Developing</h1>
        <Show
          when={session()?.isAdmin}
          fallback={
            <p class="text-sm text-foreground-muted">
              Email{" "}
              <a
                href="mailto:contact@kennan.dev"
                class="underline underline-offset-4 hover:text-primary"
              >
                contact@kennan.dev
              </a>{" "}
              for developer access.
            </p>
          }
        >
          <ul class="space-y-3">
            <li>
              <a
                href={localizeHref(
                  "/units/contributing/authoring/our-mdx-variant",
                )}
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">Contribution guide</div>
                <div class="text-sm text-foreground-muted">
                  Authoring conventions, MDX variant, components, translation.
                </div>
              </a>
            </li>
            <li>
              <a
                href={localizeHref("/dev/record")}
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">Record a lesson</div>
                <div class="text-sm text-foreground-muted">
                  Capture screen + audio for a reading or code lesson.
                </div>
              </a>
            </li>
          </ul>
        </Show>
      </main>
    </>
  );
}
