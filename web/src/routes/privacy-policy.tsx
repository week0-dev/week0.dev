import { createFileRoute } from "@tanstack/solid-router";
import { MarkdownCopy } from "@week0/markdown/copy";
import PrivacyPolicyBody from "@week0/content/privacy-policy";
import { Footer } from "~/components/Footer/Footer";
import { TopBar } from "~/components/TopBar/TopBar";

export const Route = createFileRoute("/privacy-policy")({
  head: () => ({
    links: [
      { rel: "alternate", type: "text/markdown", href: "/privacy-policy.md" },
    ],
  }),
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl px-6 py-6 prose dark:prose-invert">
        <div class="not-prose flex items-center justify-end gap-4">
          <MarkdownCopy markdownUrl="/privacy-policy.md" />
        </div>
        <PrivacyPolicyBody />
      </main>
      <Footer />
    </>
  );
}
