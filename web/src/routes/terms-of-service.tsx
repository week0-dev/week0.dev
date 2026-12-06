import { createFileRoute } from "@tanstack/solid-router";
import { MarkdownCopy } from "@learnrobotics/markdown/copy";
import TermsOfServiceBody from "@learnrobotics/content/terms-of-service";
import { TopBar } from "~/components/TopBar/TopBar";

export const Route = createFileRoute("/terms-of-service")({
  head: () => ({
    links: [
      { rel: "alternate", type: "text/markdown", href: "/terms-of-service.md" },
    ],
  }),
  component: TermsOfServicePage,
});

function TermsOfServicePage() {
  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl px-6 py-6 prose dark:prose-invert">
        <div class="not-prose flex items-center justify-end gap-4">
          <MarkdownCopy markdownUrl="/terms-of-service.md" />
        </div>
        <TermsOfServiceBody />
      </main>
    </>
  );
}
