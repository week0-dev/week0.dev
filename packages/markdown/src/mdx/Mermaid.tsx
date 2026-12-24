import { Show } from "solid-js";
import { useIsMarkdownRender } from "./markdown-render-context";

// Target of `remarkMermaid`. `svg` was drawn at build time; the markdown
// projection gets the diagram source instead, which an LLM can read.
export function Mermaid(props: { svg: string; source: string }) {
  const isMarkdown = useIsMarkdownRender();
  return (
    <Show
      when={!isMarkdown}
      fallback={
        <pre>
          <code class="language-mermaid">{props.source}</code>
        </pre>
      }
    >
      <figure class="my-6 overflow-x-auto" innerHTML={props.svg} />
    </Show>
  );
}
