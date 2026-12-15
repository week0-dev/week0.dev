import { createFileRoute } from "@tanstack/solid-router";
import { renderToMarkdown } from "@week0/markdown";
import TermsOfServiceBody from "@week0/content/terms-of-service";
import { Link, absolutizeHref } from "~/components/Link";

const handler = async () => {
  const markdown = await renderToMarkdown(() => <TermsOfServiceBody />, {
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

export const Route = createFileRoute("/terms-of-service.md")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
