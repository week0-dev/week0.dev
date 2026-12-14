import { createFileRoute } from "@tanstack/solid-router";
import { renderToMarkdown } from "@week0/markdown";
import PrivacyPolicyBody from "@week0/content/privacy-policy";

const handler = async () => {
  const markdown = await renderToMarkdown(() => <PrivacyPolicyBody />);
  return new Response(markdown, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
};

export const Route = createFileRoute("/privacy-policy.md")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
