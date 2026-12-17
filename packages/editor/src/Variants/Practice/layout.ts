import { split, stack, type PanelLayout } from "@week0/workbench";

/**
 * Practice layout - article + editor + console + a `field` panel on
 * the right. Practice lessons always ship an article, so there's no
 * article-less branch.
 *
 * `consoleTabs` is the registry's live set of console-tab ids. An empty
 * set drops the console stack entirely; when present, the right column
 * splits vertically with the field on top and the console below.
 */
export type PracticeLayoutOpts = {
  readonly withFiles: boolean;
  readonly withSnippets: boolean;
  readonly consoleTabs: readonly string[];
  /** Narrow-viewport mode: everything collapses into one tab stack with
   * article active. Replay still splits off the bottom when present. */
  readonly mobile?: boolean;
};

export function practiceLayout(opts: PracticeLayoutOpts): PanelLayout {
  console.log("[layout.practice] apply", {
    variant: opts.mobile ? "mobile" : "desktop",
    withFiles: opts.withFiles,
    withSnippets: opts.withSnippets,
    consoleTabs: opts.consoleTabs,
  });
  if (opts.mobile) return mobileLayout(opts);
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
  columns.push(rightColumn(opts));

  const remaining = 100 - sizes.reduce((a, b) => a + b, 0);
  const rightShare = opts.withFiles ? 30 : 32;
  sizes.push(remaining - rightShare);
  sizes.push(rightShare);

  return split("horizontal", columns, sizes, "root");
}

function rightColumn(opts: PracticeLayoutOpts): PanelLayout {
  const fieldStack = stack(["field"], "field", "field-col");
  if (opts.consoleTabs.length === 0) return fieldStack;
  const consoleNode = stack(opts.consoleTabs, opts.consoleTabs[0], "console");
  return split("vertical", [fieldStack, consoleNode], [55, 45], "right-col");
}

function mobileLayout(opts: PracticeLayoutOpts): PanelLayout {
  const tabs: string[] = ["article"];
  if (opts.withSnippets) tabs.push("snippets");
  tabs.push("editor");
  if (opts.withFiles) tabs.push("files");
  tabs.push("field");
  for (const t of opts.consoleTabs) tabs.push(t);
  return stack(tabs, "article", "editor");
}
