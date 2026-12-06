import { split, stack, type PanelLayout } from "@learnrobotics/workbench";

/**
 * Two presets so each code-editing variant gets a sensible default:
 *
 * - **Lesson** (`withArticle: true`): three columns across — article on the
 *   left, editor in the middle, console on the right.
 *
 *     `H[ article?, files?, editor, console? ]`
 *
 * - **Playground** (`withArticle: false`): `H[ files?, V[editor, console?] ]`
 *   — the VS-Code "terminal under code" shape.
 *
 * `consoleTabs` is the registry's live set of console-tab ids. An empty set
 * drops the console stack entirely so capability-less variants (e.g. a
 * read-only snippet) don't show an empty panel.
 *
 * The Replay tab is **not** declared here — `CodeWorkbenchShell` attaches it
 * to the `editor` stack imperatively when `props.recording` is set so it
 * works regardless of what the persisted layout already contains.
 */
export type CodeShellLayoutOpts = {
  readonly withArticle: boolean;
  readonly withFiles: boolean;
  /** If true, the article column's stack carries both `article` and
   * `snippets` tabs so users can switch between the lesson body and the
   * reference snippets without leaving the sidebar. */
  readonly withSnippets: boolean;
  /** Which console tabs the registry carries — first in the list is the
   * default active tab. Empty = no console stack. */
  readonly consoleTabs: readonly string[];
};

export function defaultCodeShellLayout(opts: CodeShellLayoutOpts): PanelLayout {
  return opts.withArticle ? lessonLayout(opts) : playgroundLayout(opts);
}

function consoleStack(
  opts: CodeShellLayoutOpts,
  id: string,
): PanelLayout | null {
  if (opts.consoleTabs.length === 0) return null;
  return stack(opts.consoleTabs, opts.consoleTabs[0], id);
}

function lessonLayout(opts: CodeShellLayoutOpts): PanelLayout {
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

function playgroundLayout(opts: CodeShellLayoutOpts): PanelLayout {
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
