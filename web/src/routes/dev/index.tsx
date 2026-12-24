import { createFileRoute, Link } from "@tanstack/solid-router";
import { Show, type Component, type JSX } from "solid-js";
import { useSession } from "@week0/db";
import { CubeIcon } from "@week0/icons/CubeIcon";
import { DatabaseIcon } from "@week0/icons/DatabaseIcon";
import { MarkdownFileIcon } from "@week0/icons/MarkdownFileIcon";
import { MicrophoneIcon } from "@week0/icons/MicrophoneIcon";
import { PackageIcon } from "@week0/icons/PackageIcon";
import { ReadIcon } from "@week0/icons/ReadIcon";
import { RobotIcon } from "@week0/icons/RobotIcon";
import { ShareIcon } from "@week0/icons/ShareIcon";
import { SitemapIcon } from "@week0/icons/SitemapIcon";
import { TextFileIcon } from "@week0/icons/TextFileIcon";
import { TopBar } from "~/components/TopBar/TopBar";
import { Footer } from "~/components/Footer/Footer";

export const Route = createFileRoute("/dev/")({
  component: DevIndex,
});

const CARD_CLASS =
  "flex h-full gap-3 rounded border border-background-offset px-4 py-3 hover:bg-background-offset";

function CardContent(props: {
  icon: Component<{ size?: number; class?: string; "aria-hidden"?: "true" }>;
  title: string;
  children: JSX.Element;
}) {
  return (
    <>
      <props.icon
        size={20}
        class="mt-0.5 shrink-0 text-foreground-muted"
        aria-hidden="true"
      />
      <div class="min-w-0">
        <div class="font-medium">{props.title}</div>
        <div class="text-sm text-foreground-muted">{props.children}</div>
      </div>
    </>
  );
}

function DevIndex() {
  const session = useSession();

  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-4xl px-6 py-12 space-y-8">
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
          <ul class="grid gap-3 sm:grid-cols-2">
            <li>
              <Link to="/dev/bundles" class={CARD_CLASS}>
                <CardContent icon={PackageIcon} title="Bundles">
                  Every bundle kind with current KV channel shas and the R2
                  objects backing them (local miniflare + remote Cloudflare).
                </CardContent>
              </Link>
            </li>
            <li>
              <Link to="/dev/cache" class={CARD_CLASS}>
                <CardContent icon={DatabaseIcon} title="Local cache">
                  Browser-side view of <code>@week0/offline</code>'s four
                  IndexedDB tables: bundles, recordings, lesson bodies, URL
                  index.
                </CardContent>
              </Link>
            </li>
            <li>
              <Link
                to="/units/$unitSlug"
                params={{
                  unitSlug: "behind-week0",
                }}
                class={CARD_CLASS}
              >
                <CardContent icon={ReadIcon} title="Behind week0">
                  Authoring conventions, MDX variant, components, translation.
                </CardContent>
              </Link>
            </li>
            <li>
              <Link to="/dev/record" class={CARD_CLASS}>
                <CardContent icon={MicrophoneIcon} title="Record a lesson">
                  Capture screen + audio for a reading or code lesson.
                </CardContent>
              </Link>
            </li>
            <li>
              <Link to="/dev/open-graph" class={CARD_CLASS}>
                <CardContent icon={ShareIcon} title="Open Graph preview">
                  Inspect the social-card metadata every page emits.
                </CardContent>
              </Link>
            </li>
            <li>
              <Link to="/dev/accept-markdown" class={CARD_CLASS}>
                <CardContent
                  icon={MarkdownFileIcon}
                  title="Accept-markdown probe"
                >
                  Fetch any route with <code>Accept: text/markdown</code> and
                  inspect the response.
                </CardContent>
              </Link>
            </li>
            <li>
              <Link to="/robots" class={CARD_CLASS}>
                <CardContent icon={RobotIcon} title="Robot poses">
                  View and configure Gus &amp; Kip poses (faces, arms, drives)
                  for use in lessons.
                </CardContent>
              </Link>
            </li>
            <li>
              <Link to="/dev/model-viewer" class={CARD_CLASS}>
                <CardContent icon={CubeIcon} title="Model viewer">
                  Three.js preview of the FreeCAD-exported glTF models under{" "}
                  <code>models/generated/</code>.
                </CardContent>
              </Link>
            </li>
            <li>
              <a href="/robots.txt" class={CARD_CLASS}>
                <CardContent icon={TextFileIcon} title="robots.txt">
                  Served at <code>/robots.txt</code>. References the sitemap and
                  disallows admin, api, dev, settings.
                </CardContent>
              </a>
            </li>
            <li>
              <a href="/sitemap.xml" class={CARD_CLASS}>
                <CardContent icon={SitemapIcon} title="sitemap.xml">
                  Served at <code>/sitemap.xml</code>. Every page in both
                  locales with hreflang alternates.
                </CardContent>
              </a>
            </li>
          </ul>
        </Show>
      </main>
      <Footer />
    </>
  );
}
