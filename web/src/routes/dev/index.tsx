import { createFileRoute, Link } from "@tanstack/solid-router";
import { Show } from "solid-js";
import { useSession } from "@week0/db";
import { TopBar } from "~/components/TopBar/TopBar";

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
              <Link
                to="/dev/bundles"
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">Bundles</div>
                <div class="text-sm text-foreground-muted">
                  Every bundle kind with current KV channel shas and the R2
                  objects backing them (local miniflare + remote Cloudflare).
                </div>
              </Link>
            </li>
            <li>
              <Link
                to="/dev/cache"
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">Local cache</div>
                <div class="text-sm text-foreground-muted">
                  Browser-side view of <code>@week0/offline</code>'s four
                  IndexedDB tables: bundles, recordings, lesson bodies, URL
                  index.
                </div>
              </Link>
            </li>
            <li>
              <Link
                to="/units/contributing/authoring/our-mdx-variant"
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">Contribution guide</div>
                <div class="text-sm text-foreground-muted">
                  Authoring conventions, MDX variant, components, translation.
                </div>
              </Link>
            </li>
            <li>
              <Link
                to="/dev/record"
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">Record a lesson</div>
                <div class="text-sm text-foreground-muted">
                  Capture screen + audio for a reading or code lesson.
                </div>
              </Link>
            </li>
            <li>
              <Link
                to="/dev/open-graph"
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">Open Graph preview</div>
                <div class="text-sm text-foreground-muted">
                  Inspect the social-card metadata every page emits.
                </div>
              </Link>
            </li>
            <li>
              <Link
                to="/dev/accept-markdown"
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">Accept-markdown probe</div>
                <div class="text-sm text-foreground-muted">
                  Fetch any route with <code>Accept: text/markdown</code> and
                  inspect the response.
                </div>
              </Link>
            </li>
            <li>
              <Link
                to="/robots"
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">Robot poses</div>
                <div class="text-sm text-foreground-muted">
                  View and configure Gus &amp; Kip poses (faces, arms, drives)
                  for use in lessons.
                </div>
              </Link>
            </li>
            <li>
              <Link
                to="/dev/model-viewer"
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">Model viewer</div>
                <div class="text-sm text-foreground-muted">
                  Three.js preview of the FreeCAD-exported glTF models under{" "}
                  <code>models/generated/</code>.
                </div>
              </Link>
            </li>
            <li>
              <a
                href="/robots.txt"
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">robots.txt</div>
                <div class="text-sm text-foreground-muted">
                  Served at <code>/robots.txt</code>. References the sitemap and
                  disallows admin, api, dev, settings.
                </div>
              </a>
            </li>
            <li>
              <a
                href="/sitemap.xml"
                class="block rounded border border-background-offset px-4 py-3 hover:bg-background-offset"
              >
                <div class="font-medium">sitemap.xml</div>
                <div class="text-sm text-foreground-muted">
                  Served at <code>/sitemap.xml</code>. Every page in both
                  locales with hreflang alternates.
                </div>
              </a>
            </li>
          </ul>
        </Show>
      </main>
    </>
  );
}
