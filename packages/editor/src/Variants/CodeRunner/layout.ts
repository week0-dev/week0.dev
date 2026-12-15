import { split, stack, type PanelLayout } from "@week0/workbench";

/**
 * Two presets so the Java code runner gets a sensible default:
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
 * drops the console stack entirely.
 *
 * The Replay tab is **not** declared here — `CodeWorkbenchShell` attaches it
 * to the `editor` stack imperatively when `props.recording` is set so it
 * works regardless of what the persisted layout already contains.
 */
export type CodeRunnerLayoutOpts = {
  readonly withArticle: boolean;
  readonly withFiles: boolean;
  /** If true, the article column's stack carries both `article` and
   * `snippets` tabs so users can switch between the lesson body and the
   * reference snippets without leaving the sidebar. */
  readonly withSnippets: boolean;
  /** Which console tabs the registry carries — first in the list is the
   * default active tab. Empty = no console stack. */
  readonly consoleTabs: readonly string[];
  /** Narrow-viewport mode: collapse to a single tab stack with article
   * active. Replay still gets split off the bottom by the shell when a
   * recording starts, matching the "lesson top, replay bottom" goal. */
  readonly mobile?: boolean;
};

export function codeRunnerLayout(opts: CodeRunnerLayoutOpts): PanelLayout {
  console.log("[layout.code-runner] apply", {
    variant: opts.mobile
      ? "mobile"
      : opts.withArticle
        ? "desktop-lesson"
        : "desktop-playground",
    withArticle: opts.withArticle,
    withFiles: opts.withFiles,
    withSnippets: opts.withSnippets,
    consoleTabs: opts.consoleTabs,
  });
  if (opts.mobile) return mobileLayout(opts);
  return opts.withArticle ? lessonLayout(opts) : playgroundLayout(opts);
}

function mobileLayout(opts: CodeRunnerLayoutOpts): PanelLayout {
  const tabs: string[] = [];
  if (opts.withArticle) tabs.push("article");
  if (opts.withSnippets) tabs.push("snippets");
  tabs.push("editor");
  if (opts.withFiles) tabs.push("files");
  for (const t of opts.consoleTabs) tabs.push(t);
  const active = opts.withArticle ? "article" : "editor";
  return stack(tabs, active, "editor");
}

function consoleStack(
  opts: CodeRunnerLayoutOpts,
  id: string,
): PanelLayout | null {
  if (opts.consoleTabs.length === 0) return null;
  return stack(opts.consoleTabs, opts.consoleTabs[0], id);
}

function lessonLayout(opts: CodeRunnerLayoutOpts): PanelLayout {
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

function playgroundLayout(opts: CodeRunnerLayoutOpts): PanelLayout {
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
