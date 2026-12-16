import { createFileRoute } from "@tanstack/solid-router";
import { renderToMarkdown } from "@week0/markdown";
import { content } from "@week0/content";
import { Link, absolutizeHref } from "~/components/Link";
import { baseLocale } from "~/paraglide/runtime";

const handler = async () => {
  const Body = await content.loadStaticPage("privacy-policy", baseLocale);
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

export const Route = createFileRoute("/privacy-policy.md")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
