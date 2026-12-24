import {
  createEffect,
  createMemo,
  createUniqueId,
  onCleanup,
  type Accessor,
} from "solid-js";
import { marked } from "marked";

export type MarkdownPreviewProps = {
  source: Accessor<string>;
};

const MERMAID_DEBOUNCE_MS = 200;

// Mermaid is large, so it loads with the first diagram. The SSR branch keeps
// its chunks out of the Worker bundle; effects never run there anyway.
const loadMermaid = import.meta.env.SSR
  ? undefined
  : () => import("@week0/markdown/mermaid");

function showDiagram(code: Element, svg: string) {
  const figure = document.createElement("figure");
  figure.className = "my-6 overflow-x-auto";
  figure.innerHTML = svg;
  (code.closest("pre") ?? code).replaceWith(figure);
}

/**
 * Renders a markdown string as HTML. Trusts the source - this is only
 * mounted inside the editor on content the user (or lesson author) owns.
 * Do not feed arbitrary input here without sanitization.
 */
export function MarkdownPreview(props: MarkdownPreviewProps) {
  let article!: HTMLElement;
  const id = createUniqueId();
  const html = createMemo(
    () => marked.parse(props.source(), { async: false }) as string,
  );

  // Diagrams from the latest pass, keyed by source, so editing the prose
  // around a diagram doesn't redraw it.
  let drawn = new Map<string, string>();

  createEffect(() => {
    html();
    if (!loadMermaid) return;

    const kept = new Map<string, string>();
    const pending: { code: Element; source: string }[] = [];
    for (const code of article.querySelectorAll("code.language-mermaid")) {
      const source = code.textContent ?? "";
      const svg = drawn.get(source);
      if (svg === undefined) {
        pending.push({ code, source });
      } else {
        kept.set(source, svg);
        showDiagram(code, svg);
      }
    }
    drawn = kept;
    if (pending.length === 0) return;

    let stale = false;
    const timer = setTimeout(async () => {
      const { renderMermaid } = await loadMermaid();
      for (const [i, { code, source }] of pending.entries()) {
        // Half-typed diagrams rarely parse; leave the code block showing.
        const svg = await renderMermaid(source, `mermaid-${id}-${i}`).catch(
          () => undefined,
        );
        if (stale) return;
        if (svg === undefined) continue;
        kept.set(source, svg);
        showDiagram(code, svg);
      }
    }, MERMAID_DEBOUNCE_MS);
    onCleanup(() => {
      stale = true;
      clearTimeout(timer);
    });
  });

  return (
    <article
      ref={article}
      class="prose max-w-none h-full overflow-auto px-4 py-3"
      innerHTML={html()}
    />
  );
}
