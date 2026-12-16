// Render a markdown string into Satori nodes. Supports the subset
// descriptions actually use: paragraph, list (unordered), listItem,
// strong, emphasis, inlineCode, text. Any other node kind collapses to
// its text content so unsupported syntax (links, images, callouts,
// tables, MDX components) never crashes the card renderer — the text
// just appears unstyled instead of broken.
//
// Parser comes from `@week0/markdown/parse` so every runtime markdown
// surface on the site goes through one place — if we later teach the
// site parser about callouts / footnotes / strikethrough, OG picks it
// up automatically.

import {
  fromMarkdown,
  type Root,
  type RootContent,
  type PhrasingContent,
  type Parent,
} from "@week0/markdown/parse";

export type SatoriNode = {
  type: string;
  props: {
    style?: Record<string, unknown>;
    children?: SatoriChildren;
  };
};

type SatoriChildren = string | SatoriNode | (string | SatoriNode)[];

export type MarkdownRenderOptions = {
  /** Base text color for prose. */
  color: string;
  /** Color used for list bullets — usually a muted accent. */
  bulletColor: string;
  /** Background color for inline code spans. */
  codeBackground: string;
  /** Base font size in px. */
  fontSize: number;
  /** Line height as a unitless multiplier. */
  lineHeight: number;
  /** Vertical gap between block-level children. */
  blockGap: number;
};

function el(
  type: string,
  style: Record<string, unknown>,
  children?: SatoriChildren,
): SatoriNode {
  const props: SatoriNode["props"] =
    children === undefined ? { style } : { style, children };
  return { type, props };
}

/** Walk any mdast node and concatenate its raw text content. Used as
 * the "I don't know this node kind" fallback so we always emit
 * something readable instead of eating the input. */
function extractText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  if (
    "value" in node &&
    typeof (node as { value: unknown }).value === "string"
  ) {
    return (node as { value: string }).value;
  }
  if ("children" in node && Array.isArray((node as Parent).children)) {
    return (node as Parent).children.map(extractText).join("");
  }
  return "";
}

function renderInline(
  nodes: readonly PhrasingContent[],
  opts: MarkdownRenderOptions,
): (SatoriNode | string)[] {
  const out: (SatoriNode | string)[] = [];
  for (const node of nodes) {
    switch (node.type) {
      case "text":
        out.push(el("span", { display: "flex" }, node.value));
        break;
      case "strong":
        out.push(
          el(
            "span",
            { display: "flex", fontWeight: 700 },
            renderInline(node.children, opts),
          ),
        );
        break;
      case "emphasis":
        out.push(
          el(
            "span",
            { display: "flex", fontStyle: "italic" },
            renderInline(node.children, opts),
          ),
        );
        break;
      case "inlineCode":
        out.push(
          el(
            "span",
            {
              display: "flex",
              fontFamily: "Fira Code",
              fontSize: `${Math.round(opts.fontSize * 0.9)}px`,
              backgroundColor: opts.codeBackground,
              padding: "2px 8px",
              borderRadius: "4px",
            },
            node.value,
          ),
        );
        break;
      case "break":
        out.push(el("span", { display: "flex" }, " "));
        break;
      default: {
        const text = extractText(node);
        if (text) out.push(el("span", { display: "flex" }, text));
        break;
      }
    }
  }
  return out;
}

function renderBlock(
  node: RootContent,
  opts: MarkdownRenderOptions,
): SatoriNode | undefined {
  switch (node.type) {
    case "paragraph":
      return el(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          flexWrap: "wrap",
          color: opts.color,
          fontSize: `${opts.fontSize}px`,
          lineHeight: opts.lineHeight,
        },
        renderInline(node.children, opts),
      );
    case "list": {
      const items = node.children
        .map((li) => renderBlock(li, opts))
        .filter((n): n is SatoriNode => n !== undefined);
      return el(
        "div",
        {
          display: "flex",
          flexDirection: "column",
          gap: `${Math.round(opts.blockGap / 2)}px`,
        },
        items,
      );
    }
    case "listItem": {
      const content = node.children
        .map((c) => renderBlock(c, opts))
        .filter((n): n is SatoriNode => n !== undefined);
      return el(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          gap: "16px",
          color: opts.color,
          fontSize: `${opts.fontSize}px`,
          lineHeight: opts.lineHeight,
        },
        [
          el(
            "div",
            { display: "flex", color: opts.bulletColor, flexShrink: 0 },
            "•",
          ),
          el(
            "div",
            {
              display: "flex",
              flexDirection: "column",
              gap: `${Math.round(opts.blockGap / 2)}px`,
              flexGrow: 1,
            },
            content,
          ),
        ],
      );
    }
    default: {
      const text = extractText(node);
      if (!text) return undefined;
      return el(
        "div",
        {
          display: "flex",
          color: opts.color,
          fontSize: `${opts.fontSize}px`,
          lineHeight: opts.lineHeight,
        },
        text,
      );
    }
  }
}

/** Parse `src` as markdown and return an array of Satori block nodes
 * ready to drop into a column-flex container. */
export function renderMarkdownNodes(
  src: string,
  opts: MarkdownRenderOptions,
): SatoriNode[] {
  const tree: Root = fromMarkdown(src);
  return tree.children
    .map((n) => renderBlock(n, opts))
    .filter((n): n is SatoriNode => n !== undefined);
}
