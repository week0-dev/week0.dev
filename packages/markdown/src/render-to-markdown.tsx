import type { Component, JSX } from "solid-js";
import { renderToStringAsync } from "solid-js/web";
import { htmlToMarkdown } from "./html-to-markdown";
import { MarkdownRenderContext } from "./mdx/markdown-render-context";
import {
  MdxAnchorOverrideContext,
  type MdxAnchorProps,
} from "./mdx/link-override";

export interface RenderToMarkdownOptions {
  // MDX authored links (`[text](/foo)`) render through this component in
  // place of the default `<a>`. Lets `web/` inject a Link that emits
  // absolute hrefs and keeps TanStack client-side routing.
  anchorComponent?: Component<MdxAnchorProps>;
  // Rewrite every anchor and image href/src before they land in markdown
  // - catches raw `<a>` tags that bypass the MDX components map (e.g.
  // custom components that render Solid `<a>` directly).
  absolutizeHref?: (href: string | null) => string | null;
}

// The single entrypoint for MDX → markdown projection. SSR-renders the JSX
// inside `MarkdownRenderContext` (so author components collapse to static
// variants), then runs the HTML through `htmlToMarkdown`.
//
// Pass a thunk so the caller can wrap in their own providers inline
// (e.g. `<CitationsProvider>{...}<CitationList/></CitationsProvider>`).
export async function renderToMarkdown(
  render: () => JSX.Element,
  options?: RenderToMarkdownOptions,
): Promise<string> {
  const html = await renderToStringAsync(() => (
    <MarkdownRenderContext.Provider value={true}>
      <MdxAnchorOverrideContext.Provider value={options?.anchorComponent}>
        {render()}
      </MdxAnchorOverrideContext.Provider>
    </MarkdownRenderContext.Provider>
  ));

  return htmlToMarkdown(html, { absolutizeHref: options?.absolutizeHref });
}
