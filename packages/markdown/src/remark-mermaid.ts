import type { Code, Parent, Root } from "mdast";
import type { MdxJsxAttribute, MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import { visit } from "unist-util-visit";
// Self-reference, not `./mermaid`: Node loads this file directly for the Vite
// config and needs the `.ts` path that the exports map supplies.
import { renderMermaid } from "@week0/markdown/mermaid";

// Rewrites ```mermaid fences into `<Mermaid svg={…} source={…} />`, drawing
// the diagram at build time so lesson pages never download Mermaid itself.
// `source` rides along for the markdown projection.

type MessageFile = {
  fail(reason: string, options: { place?: Code["position"] }): never;
};

export function remarkMermaid() {
  return async (tree: Root, file: MessageFile): Promise<void> => {
    const fences: { node: Code; parent: Parent }[] = [];
    visit(tree, "code", (node: Code, _index, parent) => {
      if (node.lang === "mermaid" && parent) fences.push({ node, parent });
    });

    for (const [i, { node, parent }] of fences.entries()) {
      let svg: string;
      try {
        svg = await renderMermaid(
          node.value,
          `mermaid-${hash(node.value)}-${i}`,
        );
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        file.fail(`Invalid mermaid diagram: ${reason}`, {
          place: node.position,
        });
      }
      const element: MdxJsxFlowElement = {
        type: "mdxJsxFlowElement",
        name: "Mermaid",
        attributes: [
          stringAttribute("svg", svg),
          stringAttribute("source", node.value),
        ],
        children: [],
      };
      parent.children.splice(parent.children.indexOf(node), 1, element);
    }
  };
}

// Emits `name={"…"}` rather than `name="…"`. JSX string attributes have their
// own entity and newline rules, which would corrupt SVG and diagram source.
function stringAttribute(name: string, value: string): MdxJsxAttribute {
  const raw = JSON.stringify(value);
  return {
    type: "mdxJsxAttribute",
    name,
    value: {
      type: "mdxJsxAttributeValueExpression",
      value: raw,
      data: {
        estree: {
          type: "Program",
          sourceType: "module",
          comments: [],
          body: [
            {
              type: "ExpressionStatement",
              expression: { type: "Literal", value, raw },
            },
          ],
        },
      },
    },
  };
}

// FNV-1a. Keeps ids stable across builds and distinct between two documents
// shown on the same page.
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  return (h >>> 0).toString(36);
}
