import { createMermaid } from "mermaid";

// The one Mermaid configuration, shared by the build-time remark plugin and
// the browser-side editor preview. Mermaid 13 renders without a DOM, so the
// same call works in Node and in the browser.
//
// This module costs well over 100 KB gzipped. Browser code must import it
// dynamically, and only once there is a diagram to draw.
//
// Colors come from the `--mermaid-*` custom properties in
// `web/src/styles.css`, so a palette switch needs no re-render.
const mermaid = createMermaid();
mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });

/** Render a diagram to an SVG string. `id` must be unique within the page.
 *  Rejects with a `MermaidError` when the source doesn't parse. */
export async function renderMermaid(
  source: string,
  id: string,
): Promise<string> {
  const { svg } = await mermaid.render(id, source);
  return svg;
}
