import { split, stack, type PanelLayout } from "@week0/workbench";

/**
 * MarkdownViewer layout — article on the left, editor in the middle,
 * a live preview of the student's `.md` source on the right. No
 * console, no compile, no Run. Markdown lessons always ship an
 * article, so there's no article-less branch.
 */
export type MarkdownViewerLayoutOpts = {
  readonly withFiles: boolean;
  readonly withSnippets: boolean;
};

export function markdownViewerLayout(
  opts: MarkdownViewerLayoutOpts,
): PanelLayout {
  const articleTabs = opts.withSnippets
    ? (["article", "snippets"] as const)
    : (["article"] as const);
  const columns: PanelLayout[] = [
    stack([...articleTabs], "article", "article-col"),
  ];
  const sizes: number[] = [28];

  if (opts.withFiles) {
    columns.push(stack(["files"], "files", "files-col"));
    sizes.push(12);
  }

  columns.push(stack(["editor"], "editor", "editor"));
  columns.push(stack(["preview"], "preview", "preview-col"));

  const remaining = 100 - sizes.reduce((a, b) => a + b, 0);
  const previewShare = opts.withFiles ? 28 : 32;
  sizes.push(remaining - previewShare);
  sizes.push(previewShare);

  return split("horizontal", columns, sizes, "root");
}
