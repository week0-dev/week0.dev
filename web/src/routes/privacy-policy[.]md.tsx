import { createFileRoute } from "@tanstack/solid-router";
import { renderToMarkdown } from "@week0/markdown";
// TODO(wave-6): migrate to content.loadStaticPage("privacy-policy", locale).
import PrivacyPolicyBody from "../../../content/privacy_policy/body.en.mdx";
import { Link, absolutizeHref } from "~/components/Link";

const handler = async () => {
  const markdown = await renderToMarkdown(() => <PrivacyPolicyBody />, {
    anchorComponent: Link,
    absolutizeHref,
  });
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
