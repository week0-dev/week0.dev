import type { Blockquote, Paragraph, Root, Text } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import { visit } from "unist-util-visit";

// Authored callouts use a blockquote whose first line is a sentinel:
//
//   > week0:opinion
//   >
//   > I think static types catch bugs you'd miss in review.
//
// This plugin rewrites qualifying blockquotes into `<Callout kind="opinion">`
// MDX JSX elements so the body stays pure markdown and remark handles the
// inner content (headings, lists, emphasis) natively.
const SENTINEL = /^week0:([a-z]+)[\t ]*(?:\r?\n|$)/;

// Callout values the plugin accepts. Kept narrow on purpose - unknown
// kinds pass through as plain blockquotes rather than silently rendering
// the default Callout styling.
const KINDS = new Set(["note", "warn", "tip", "opinion", "important"]);

export function remarkCallouts() {
  return (tree: Root): void => {
    visit(tree, "blockquote", (node: Blockquote, index, parent) => {
      if (parent == null || index == null) return;
      const first = node.children[0];
      if (!first || first.type !== "paragraph") return;
      const firstText = (first as Paragraph).children[0];
      if (!firstText || firstText.type !== "text") return;

      const match = (firstText as Text).value.match(SENTINEL);
      if (!match) return;
      const kind = match[1]!;
      if (!KINDS.has(kind)) return;

      // Strip the sentinel from the first text node. If content followed
      // on subsequent lines of the same paragraph (no blank `>` separator),
      // keep it as a fresh paragraph so nothing is lost.
      const tailValue = (firstText as Text).value.slice(match[0].length);
      const otherInlines = (first as Paragraph).children.slice(1);
      const newFirstParaChildren: Paragraph["children"] = [];
      if (tailValue.length > 0) {
        newFirstParaChildren.push({ type: "text", value: tailValue });
      }
      newFirstParaChildren.push(...otherInlines);
      const tail = node.children.slice(1);
      const children =
        newFirstParaChildren.length > 0
          ? ([
              {
                type: "paragraph",
                children: newFirstParaChildren,
              } as Paragraph,
              ...tail,
            ] as Blockquote["children"])
          : tail;

      const element: MdxJsxFlowElement = {
        type: "mdxJsxFlowElement",
        name: "Callout",
        attributes: [{ type: "mdxJsxAttribute", name: "kind", value: kind }],
        children,
      };
      parent.children.splice(index, 1, element);
    });
  };
}
