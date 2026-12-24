import { readFile } from "node:fs/promises";
import { dirname, resolve as resolvePath } from "node:path";
import type { Plugin } from "vite";
import mdx from "@mdx-js/rollup";
import { gfmFootnote } from "micromark-extension-gfm-footnote";
import { gfmStrikethrough } from "micromark-extension-gfm-strikethrough";
import { gfmTable } from "micromark-extension-gfm-table";
import { gfmTaskListItem } from "micromark-extension-gfm-task-list-item";
import {
  gfmFootnoteFromMarkdown,
  gfmFootnoteToMarkdown,
} from "mdast-util-gfm-footnote";
import {
  gfmStrikethroughFromMarkdown,
  gfmStrikethroughToMarkdown,
} from "mdast-util-gfm-strikethrough";
import { gfmTableFromMarkdown, gfmTableToMarkdown } from "mdast-util-gfm-table";
import {
  gfmTaskListItemFromMarkdown,
  gfmTaskListItemToMarkdown,
} from "mdast-util-gfm-task-list-item";
import { remarkCallouts } from "@week0/markdown/remark-callouts";
import { remarkMermaid } from "@week0/markdown/remark-mermaid";

// Hand-picked GFM subset: tables, strikethrough, task lists, footnotes.
// Explicitly omits `gfm-autolink-literal`, which would turn any bare URL
// in prose into a clickable link - undesirable for lesson text where
// URLs often appear as examples, not navigation targets. If you want
// autolinks back later, add `gfmAutolinkLiteral()` to the micromark list
// and `gfmAutolinkLiteralFromMarkdown`/`-ToMarkdown` to the mdast lists.
// `gfm-tagfilter` is deliberately omitted: it sanitizes micromark's raw
// HTML output, but MDX turns raw HTML into JSX before that path runs, so
// the extension is a no-op in this pipeline.
export function remarkGfmNoAutolinks(this: { data: () => object }): void {
  const data = this.data() as Record<string, unknown[]>;
  const push = (field: string, value: unknown) => {
    const list = (data[field] ??= []) as unknown[];
    list.push(value);
  };
  push("micromarkExtensions", gfmFootnote());
  push("micromarkExtensions", gfmStrikethrough());
  push("micromarkExtensions", gfmTable());
  push("micromarkExtensions", gfmTaskListItem());
  push("fromMarkdownExtensions", gfmFootnoteFromMarkdown());
  push("fromMarkdownExtensions", gfmStrikethroughFromMarkdown());
  push("fromMarkdownExtensions", gfmTableFromMarkdown());
  push("fromMarkdownExtensions", gfmTaskListItemFromMarkdown());
  push("toMarkdownExtensions", gfmFootnoteToMarkdown());
  push("toMarkdownExtensions", gfmStrikethroughToMarkdown());
  push("toMarkdownExtensions", gfmTableToMarkdown());
  push("toMarkdownExtensions", gfmTaskListItemToMarkdown());
}

// Assign kebab-case `id` attributes to every heading (h1–h6) so lesson
// prose can be deep-linked and a future TOC can anchor to sections.
// Slug source is the heading's text content, lowercased, with runs of
// non-[a-z0-9] collapsed to a single `-` and surrounding `-` trimmed.
// Within a single document, repeated slugs get a `-2`, `-3`, … suffix so
// every id stays unique.
const HEADING_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function hastText(node: HastNode): string {
  if (node.type === "text") return node.value ?? "";
  if (node.children) {
    let out = "";
    for (const child of node.children) out += hastText(child);
    return out;
  }
  return "";
}

export function rehypeHeadingIds() {
  return (tree: HastNode): void => {
    const seen = new Map<string, number>();
    const visit = (node: HastNode) => {
      if (
        node.type === "element" &&
        node.tagName &&
        HEADING_TAGS.has(node.tagName)
      ) {
        const props = (node.properties ??= {});
        if (typeof props.id !== "string" || props.id.length === 0) {
          const base = slugify(hastText(node));
          if (base) {
            const count = (seen.get(base) ?? 0) + 1;
            seen.set(base, count);
            props.id = count === 1 ? base : `${base}-${count}`;
          }
        }
      }
      if (node.children) {
        for (const child of node.children) visit(child);
      }
    };
    visit(tree);
  };
}

// Factory for the `@mdx-js/rollup` plugin configured with our full remark/
// rehype chain. Returns a Vite-plugin-shaped object with `enforce: "pre"`
// so MDX runs ahead of other transforms. Spread it into the `plugins`
// array: `plugins: [mdxVitePlugin(), ...]`.
export function mdxVitePlugin(options?: Parameters<typeof mdx>[0]) {
  return {
    enforce: "pre" as const,
    ...mdx({
      jsx: true,
      providerImportSource: "@week0/markdown/mdx-provider",
      remarkPlugins: [remarkGfmNoAutolinks, remarkCallouts, remarkMermaid],
      rehypePlugins: [rehypeHeadingIds],
      ...options,
    }),
  };
}

const MD_RAW_QUERY = "?raw";
const MD_RAW_VIRTUAL_PREFIX = "\0virtual:md-raw:";

// Imports of `*.md?raw` resolve to a virtual module whose default export
// is the file's raw text. Vite's built-in `?raw` handling doesn't survive
// the Cloudflare worker env runner, so we route it through a `\0`-prefixed
// virtual module that no other plugin claims.
export function mdRaw(): Plugin {
  return {
    name: "md-raw",
    enforce: "pre",
    resolveId(source, importer) {
      if (!source.endsWith(".md" + MD_RAW_QUERY)) return;
      const bare = source.slice(0, -MD_RAW_QUERY.length);
      const abs = importer
        ? resolvePath(dirname(importer), bare)
        : resolvePath(bare);
      return MD_RAW_VIRTUAL_PREFIX + abs;
    },
    async load(id: string) {
      if (!id.startsWith(MD_RAW_VIRTUAL_PREFIX)) return;
      const abs = id.slice(MD_RAW_VIRTUAL_PREFIX.length);
      const src = await readFile(abs, "utf8");
      return `export default ${JSON.stringify(src)};`;
    },
  };
}
