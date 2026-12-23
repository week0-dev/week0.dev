import { createFileRoute } from "@tanstack/solid-router";
import { renderToMarkdown } from "@week0/markdown";
import { content } from "@week0/content";
import { Link, absolutizeHref } from "~/components/Link";
import { BASE_LOCALE as baseLocale } from "@week0/i18n";

const handler = async () => {
  const Body = await content.loadStaticPage("terms-of-service", baseLocale);
  const markdown = await renderToMarkdown(() => <Body />, {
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
