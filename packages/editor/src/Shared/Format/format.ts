export type FormatLanguage = "java" | "markdown";

// web-tree-sitter 0.26.9 (pulled in by prettier-plugin-java) does
// `globalThis.process?.versions.node` to detect Node. The optional chain
// guards `process` but not `process.versions`, so if *something* in the
// stack injects a bare `process` object into the browser (Vite/Cloudflare
// plugin shims, a dep that polyfills `process.env`), the browser throws
// "can't access property 'node', globalThis.process.versions is undefined"
// and the plugin's top-level `parser` promise rejects forever.
function ensureProcessVersionsShim() {
  const proc = (globalThis as { process?: { versions?: unknown } }).process;
  if (proc && proc.versions == null) {
    proc.versions = {};
  }
}

export async function formatSource(
  source: string,
  language: FormatLanguage,
  tabSize: number,
): Promise<string> {
  ensureProcessVersionsShim();
  const { format } = await import("prettier/standalone");
  if (language === "java") {
    const plugin = await import("prettier-plugin-java");
    return format(source, {
      parser: "java",
      // prettier-plugin-java ships CJS; the default export is the plugin.
      plugins: [(plugin as { default?: unknown }).default ?? plugin],
      tabWidth: tabSize,
      useTabs: false,
    });
  }
  const md = await import("prettier/plugins/markdown");
  return format(source, {
    parser: "markdown",
    plugins: [md],
    tabWidth: tabSize,
    useTabs: false,
  });
}
