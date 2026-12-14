import type { JSX } from "solid-js";
import { renderToStringAsync } from "solid-js/web";
import { htmlToMarkdown } from "./html-to-markdown";
import { MarkdownRenderContext } from "./mdx/markdown-render-context";

// The single entrypoint for MDX → markdown projection. SSR-renders the JSX
// inside `MarkdownRenderContext` (so author components collapse to static
// variants), then runs the HTML through `htmlToMarkdown`.
//
// Pass a thunk so the caller can wrap in their own providers inline
// (e.g. `<CitationsProvider>{...}<CitationList/></CitationsProvider>`).
export async function renderToMarkdown(
  render: () => JSX.Element,
): Promise<string> {
  const html = await renderToStringAsync(() => (
    <MarkdownRenderContext.Provider value={true}>
      {render()}
    </MarkdownRenderContext.Provider>
  ));
  return htmlToMarkdown(html);
}
