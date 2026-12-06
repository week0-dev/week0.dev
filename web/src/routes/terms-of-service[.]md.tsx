import { createFileRoute } from "@tanstack/solid-router";
import { renderToStringAsync } from "solid-js/web";
import { htmlToMarkdown } from "@learnrobotics/markdown";
import { MarkdownRenderContext } from "@learnrobotics/markdown/mdx";
import TermsOfServiceBody from "@learnrobotics/content/terms-of-service";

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
