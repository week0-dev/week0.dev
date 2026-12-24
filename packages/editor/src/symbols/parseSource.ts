// Parse user Java source into symbol-store entries using tree-sitter.
//
// Runs on debounced editor edits so autocomplete + hover reflect
// classes the student has typed but not yet successfully compiled.
// Tree-sitter's error recovery means half-typed source still produces
// a tree - nodes it couldn't parse become ERROR nodes, which we skip.
//
// The parser initializes once per CodeRunnerProvider (async). Until it
// resolves, user classes come from the `"compiled"` event's class-name
// list. After it resolves, this takes over as the primary source of
// user entries.

import { Parser, Language, type Node } from "web-tree-sitter";
import tsWasmUrl from "web-tree-sitter/web-tree-sitter.wasm?url";
import javaWasmUrl from "tree-sitter-wasms/out/tree-sitter-java.wasm?url";
import type { ClassKind } from "./store";

export type UserClassEntry = {
  internalName: string;
  simpleName: string;
  packageName: string;
  kind: ClassKind;
  modifiers: readonly string[];
  /** Raw source text of the extends clause minus the `extends` keyword
   *  (e.g. `ArrayList<String>`). Absent for interfaces + for classes
   *  whose super is `Object`. */
  extendsSource?: string;
  /** Raw source text of each implemented interface (or extended
   *  super-interfaces, for interface declarations). */
  implementsSource?: readonly string[];
  /** First paragraph of the Javadoc-style Javadoc comment immediately
   *  above the declaration, stripped of markers. */
  javadoc?: string;
};

let parserPromise: Promise<Parser> | undefined;

/** Lazy, one-shot init. Subsequent callers share the same Parser
 *  instance - tree-sitter parsing is single-threaded but fast enough
 *  that we don't need a pool. */
export function initUserParser(): Promise<Parser> {
  if (!parserPromise) {
    parserPromise = (async () => {
      await Parser.init({ locateFile: () => tsWasmUrl });
      const parser = new Parser();
      const java = await Language.load(javaWasmUrl);
      parser.setLanguage(java);
      return parser;
    })();
  }
  return parserPromise;
}

const TYPE_NODE_KINDS: Record<string, ClassKind> = {
  class_declaration: "class",
  interface_declaration: "interface",
  enum_declaration: "enum",
  record_declaration: "record",
  annotation_type_declaration: "annotation",
};

function nodeText(node: Node | null): string {
  return node ? node.text : "";
}

/** Walk a `modifiers` node's children; return the keyword tokens
 *  (dropping annotations). Source order preserved. */
function extractModifiers(modifiersNode: Node | null): string[] {
  if (!modifiersNode) return [];
  const out: string[] = [];
  for (let i = 0; i < modifiersNode.namedChildCount; i++) {
    const child = modifiersNode.namedChild(i);
    if (!child) continue;
    if (child.type === "marker_annotation" || child.type === "annotation")
      continue;
    out.push(child.type);
  }
  // Tree-sitter also surfaces modifier keywords as *anonymous* children;
  // the loop above might miss them. Walk once through source tokens as
  // a fallback.
  if (out.length === 0) {
    const text = modifiersNode.text;
    for (const kw of [
      "public",
      "private",
      "protected",
      "static",
      "final",
      "abstract",
      "sealed",
      "non-sealed",
    ]) {
      if (new RegExp(`\\b${kw}\\b`).test(text)) out.push(kw);
    }
  }
  return out;
}

/** Return the text of the Javadoc-style comment immediately above `node`,
 *  if any, with the leading `/**`, trailing `*\/`, and per-line `*`
 *  markers stripped - plus trimmed to the first paragraph. */
function extractJavadoc(node: Node): string | undefined {
  // The CST's preceding sibling (including anonymous) can be a
  // `block_comment`. We walk up to the parent and look at the
  // sibling before this one.
  const parent = node.parent;
  if (!parent) return undefined;
  const idx = parent.children.findIndex((c) => c?.id === node.id);
  if (idx <= 0) return undefined;
  const prev = parent.children[idx - 1];
  if (!prev || prev.type !== "block_comment") return undefined;
  const raw = prev.text.trim();
  if (!raw.startsWith("/**")) return undefined;
  const body = raw.slice(3, -2).trim();
  const unStarred = body
    .split("\n")
    .map((line) => line.replace(/^\s*\*\s?/, ""))
    .join("\n")
    .trim();
  // First paragraph only (up to the first `@tag` line or blank line).
  const firstParaEnd = unStarred.search(/\n\s*\n|\n\s*@/);
  return firstParaEnd >= 0
    ? unStarred.slice(0, firstParaEnd).trim()
    : unStarred;
}

/** Internal names of top-level types declared in a program, plus
 *  their metadata. Nested types are skipped in v1 - member
 *  completion will fold them in. */
function walkProgram(
  root: Node,
  pkg: string,
  push: (entry: UserClassEntry) => void,
): void {
  for (let i = 0; i < root.namedChildCount; i++) {
    const child = root.namedChild(i);
    if (!child) continue;
    const kind = TYPE_NODE_KINDS[child.type];
    if (!kind) continue;
    const nameNode = child.childForFieldName("name");
    if (!nameNode) continue;
    const simpleName = nameNode.text;
    const modifiersNode = child.childForFieldName("modifiers");
    const modifiers = extractModifiers(modifiersNode);
    const superclassNode = child.childForFieldName("superclass");
    // tree-sitter-java: `superclass` field holds a node whose text is
    // `extends Foo` (including the keyword). Strip the keyword to
    // match the rendering convention.
    const extendsSource = superclassNode
      ? nodeText(superclassNode)
          .replace(/^\s*extends\s+/, "")
          .trim() || undefined
      : undefined;
    // Implements / super-interfaces: the field name differs by
    // declaration kind. class_declaration uses `interfaces`;
    // interface_declaration uses `extends_interfaces`; enum and
    // record also use `interfaces`.
    const implementsNode =
      child.childForFieldName("interfaces") ??
      child.childForFieldName("extends_interfaces");
    const implementsSource = implementsNode
      ? (nodeText(implementsNode)
          .replace(/^\s*(implements|extends)\s+/, "")
          .split(",")
          .map((s) => s.trim())
          .filter((s) => s.length > 0) as readonly string[])
      : undefined;
    const javadoc = extractJavadoc(child);
    const pkgInternal = pkg ? pkg.replace(/\./g, "/") + "/" : "";
    push({
      internalName: pkgInternal + simpleName,
      simpleName,
      packageName: pkg,
      kind,
      modifiers,
      extendsSource,
      implementsSource:
        implementsSource && implementsSource.length > 0
          ? implementsSource
          : undefined,
      javadoc,
    });
  }
}

function extractPackage(root: Node): string {
  for (let i = 0; i < root.namedChildCount; i++) {
    const child = root.namedChild(i);
    if (child?.type === "package_declaration") {
      const ident = child.namedChild(0);
      return ident ? ident.text : "";
    }
  }
  return "";
}

/** Walk top-level `import_declaration` nodes. Static imports are
 *  dropped; wildcards are preserved as `"java.util.*"`. */
function extractFileImports(root: Node): string[] {
  const out: string[] = [];
  for (let i = 0; i < root.namedChildCount; i++) {
    const child = root.namedChild(i);
    if (child?.type !== "import_declaration") continue;
    const text = child.text.trim();
    // Match `import [static] FQCN[.*];`
    const m = /^import\s+(static\s+)?([\w.]+(?:\.\*)?)\s*;/.exec(text);
    if (!m) continue;
    if (m[1]) continue;
    out.push(m[2]!);
  }
  return out;
}

export type UserSymbols = {
  classes: UserClassEntry[];
  /** FQCN imports per file path (static filtered, wildcards kept). */
  imports: Record<string, string[]>;
};

/** Parse every `.java` file in `files` and return user classes + each
 *  file's imports. Safe to call on every debounced edit - parsing one
 *  20KB file is sub-millisecond. */
export async function extractUserSymbols(
  files: Record<string, string>,
): Promise<UserSymbols> {
  const parser = await initUserParser();
  const classes: UserClassEntry[] = [];
  const imports: Record<string, string[]> = {};
  const seen = new Set<string>();
  for (const [path, content] of Object.entries(files)) {
    if (!path.endsWith(".java")) continue;
    const tree = parser.parse(content);
    if (!tree) continue;
    try {
      const pkg = extractPackage(tree.rootNode);
      imports[path] = extractFileImports(tree.rootNode);
      walkProgram(tree.rootNode, pkg, (entry) => {
        if (seen.has(entry.internalName)) return;
        seen.add(entry.internalName);
        classes.push(entry);
      });
    } finally {
      tree.delete();
    }
  }
  return { classes, imports };
}
