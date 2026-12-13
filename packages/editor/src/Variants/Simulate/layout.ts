import { split, stack, type PanelLayout } from "@week0/workbench";

/**
 * Simulate's default layout. Starts as a parity copy of the CodeRunner
 * layout so the two variants look the same today; Simulate will grow its
 * own stacks for inputs, outputs, waveforms, etc. right here without
 * reshaping the code-runner preset.
 *
 * `consoleTabs` is the registry's live set of console-tab ids. An empty
 * set drops the console stack entirely.
 */
export type SimulateLayoutOpts = {
  readonly withArticle: boolean;
  readonly withFiles: boolean;
  readonly withSnippets: boolean;
  readonly consoleTabs: readonly string[];
};

export function simulateLayout(opts: SimulateLayoutOpts): PanelLayout {
  return opts.withArticle ? lessonLayout(opts) : playgroundLayout(opts);
}

function consoleStack(
  opts: SimulateLayoutOpts,
  id: string,
): PanelLayout | null {
  if (opts.consoleTabs.length === 0) return null;
  return stack(opts.consoleTabs, opts.consoleTabs[0], id);
}

function lessonLayout(opts: SimulateLayoutOpts): PanelLayout {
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

  const consoleNode = consoleStack(opts, "console-col");
  if (consoleNode) columns.push(consoleNode);

  const remaining = 100 - sizes.reduce((a, b) => a + b, 0);
  if (consoleNode) {
    const consoleShare = opts.withFiles ? 25 : 28;
    sizes.push(remaining - consoleShare);
    sizes.push(consoleShare);
  } else {
    sizes.push(remaining);
  }

  return split("horizontal", columns, sizes, "root");
}

function playgroundLayout(opts: SimulateLayoutOpts): PanelLayout {
  const editorStack = stack(["editor"], "editor", "editor");
  const consoleNode = consoleStack(opts, "console");

  const mainColumn: PanelLayout = consoleNode
    ? split("vertical", [editorStack, consoleNode], [65, 35], "main")
    : editorStack;

  if (!opts.withFiles) return mainColumn;

  return split(
    "horizontal",
    [stack(["files"], "files", "files-col"), mainColumn],
    [18, 82],
    "root",
  );
}
