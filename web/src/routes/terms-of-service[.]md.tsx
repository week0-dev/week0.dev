import { createFileRoute } from "@tanstack/solid-router";
import { renderToMarkdown } from "@week0/markdown";
// TODO(wave-6): migrate to content.loadStaticPage("terms-of-service", locale).
import TermsOfServiceBody from "../../../content/terms_of_service/body.en.mdx";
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
