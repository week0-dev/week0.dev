import { createFileRoute } from "@tanstack/solid-router";
import { renderToStringAsync } from "solid-js/web";
import { htmlToMarkdown } from "@learnrobotics/markdown";
import { MarkdownRenderContext } from "@learnrobotics/markdown/mdx";
import FaqBody from "@learnrobotics/content/faq";

// Plain-markdown view of the FAQ. Linked from /llms.txt and from the HTML
// page's `<link rel="alternate" type="text/markdown">`. Also what the FAQ
// page's "Copy Markdown" button fetches.
const handler = async () => {
  const html = await renderToStringAsync(() => (
    <MarkdownRenderContext.Provider value={true}>
      <FaqBody />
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

export const Route = createFileRoute("/faq.md")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
