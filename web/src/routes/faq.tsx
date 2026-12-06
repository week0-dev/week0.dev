import { createFileRoute } from "@tanstack/solid-router";
import { MarkdownCopy } from "@learnrobotics/markdown/copy";
import FaqBody from "@learnrobotics/content/faq";
import { TopBar } from "~/components/TopBar/TopBar";

export const Route = createFileRoute("/faq")({
  head: () => ({
    links: [{ rel: "alternate", type: "text/markdown", href: "/faq.md" }],
  }),
  component: FaqPage,
});

function FaqPage() {
  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl px-6 py-6 prose dark:prose-invert">
        <div class="not-prose flex items-center justify-between gap-4">
          <h1 class="text-3xl font-semibold tracking-tight">FAQ</h1>
          <MarkdownCopy markdownUrl="/faq.md" />
        </div>
        <FaqBody />
      </main>
    </>
  );
}
