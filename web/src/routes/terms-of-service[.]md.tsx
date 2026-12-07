import { createFileRoute } from "@tanstack/solid-router";
import { renderToStringAsync } from "solid-js/web";
import { htmlToMarkdown } from "@week0/markdown";
import { MarkdownRenderContext } from "@week0/markdown/mdx";
import TermsOfServiceBody from "@week0/content/terms-of-service";

const handler = async () => {
  const html = await renderToStringAsync(() => (
    <MarkdownRenderContext.Provider value={true}>
      <TermsOfServiceBody />
    </MarkdownRenderContext.Provider>
  ));
  const markdown = await htmlToMarkdown(html);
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
