// Pure helpers for Java auto-import + completion filtering. Kept
// Monaco-free so the whole combined behavior is node-testable without
// a browser. `buildAutoImportEdit` returns a bare `{ range, text }`
// shape — the caller maps it into Monaco's `ISingleEditOperation`.

export type ImportInsertion = {
  /** 1-indexed line where the new import line should land. */
  readonly line: number;
  /** Prefix inserted text with a blank line (used when inserting
   *  directly after a `package …;` line with no existing imports). */
  readonly needsLeadingBlank: boolean;
};

export type AutoImportEdit = {
  readonly range: {
    readonly startLineNumber: number;
    readonly startColumn: number;
    readonly endLineNumber: number;
    readonly endColumn: number;
  };
  readonly text: string;
};

const IMPORT_RE = /^\s*import\s+(static\s+)?([\w.]+(?:\.\*)?)\s*;/;
const PACKAGE_RE = /^\s*package\s+[\w.]+\s*;/;

export function extractImports(modelText: string): string[] {
  const out: string[] = [];
  for (const line of modelText.split(/\r?\n/)) {
    const m = IMPORT_RE.exec(line);
    if (!m) continue;
    if (m[1]) continue; // skip `import static …`
    out.push(m[2]);
  }
  return out;
}

export function computeImportInsertion(modelText: string): ImportInsertion {
  const lines = modelText.split(/\r?\n/);
  let lastImport = -1;
  let packageLine = -1;
  for (let i = 0; i < lines.length; i++) {
    if (IMPORT_RE.test(lines[i])) lastImport = i;
    else if (packageLine === -1 && PACKAGE_RE.test(lines[i])) packageLine = i;
  }
  if (lastImport >= 0) {
    return { line: lastImport + 2, needsLeadingBlank: false };
  }
  if (packageLine >= 0) {
    return { line: packageLine + 2, needsLeadingBlank: true };
  }
  return { line: 1, needsLeadingBlank: false };
}

function fqcnPackage(fqcn: string): string {
  const dot = fqcn.lastIndexOf(".");
  return dot === -1 ? "" : fqcn.slice(0, dot);
}

/** Is `fqcn` covered by the file's imports (explicit or wildcard)? */
function isCoveredByImports(
  fqcn: string,
  fileImports: readonly string[],
): boolean {
  if (fileImports.includes(fqcn)) return true;
  const pkg = fqcnPackage(fqcn);
  return fileImports.includes(`${pkg}.*`);
}

export function buildVisibleFqcnSet(args: {
  anticipatedImports: readonly string[];
  fileImports: readonly string[];
  userClassFqcns: readonly string[];
  allFqcns: readonly string[];
}): Set<string> {
  const visible = new Set<string>();
  for (const f of args.anticipatedImports) visible.add(f);
  for (const f of args.userClassFqcns) visible.add(f);
  // java.lang is always implicitly imported in Java.
  for (const f of args.allFqcns) {
    if (fqcnPackage(f) === "java.lang") visible.add(f);
  }
  // Explicit + wildcard file imports.
  const wildcards = args.fileImports.filter((f) => f.endsWith(".*"));
  const explicit = args.fileImports.filter((f) => !f.endsWith(".*"));
  for (const f of explicit) visible.add(f);
  if (wildcards.length) {
    const wildcardPkgs = new Set(wildcards.map((w) => w.slice(0, -2)));
    for (const f of args.allFqcns) {
      if (wildcardPkgs.has(fqcnPackage(f))) visible.add(f);
    }
  }
  return visible;
}

export function buildAutoImportEdit(args: {
  fqcn: string;
  fileImports: readonly string[];
  modelText: string;
}): AutoImportEdit | undefined {
  if (fqcnPackage(args.fqcn) === "java.lang") return undefined;
  if (isCoveredByImports(args.fqcn, args.fileImports)) return undefined;
  const { line, needsLeadingBlank } = computeImportInsertion(args.modelText);
  const text = `${needsLeadingBlank ? "\n" : ""}import ${args.fqcn};\n`;
  return {
    range: {
      startLineNumber: line,
      startColumn: 1,
      endLineNumber: line,
      endColumn: 1,
    },
    text,
  };
}
