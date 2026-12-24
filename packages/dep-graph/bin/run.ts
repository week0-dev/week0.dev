import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { logger as rootLogger } from "@week0/logging";

const logger = rootLogger.child({ scope: "dep-graph" });

const here = dirname(fileURLToPath(import.meta.url));
const pkgDir = resolve(here, "..");
const rootDir = resolve(pkgDir, "../..");
const configsDir = join(pkgDir, "src/configs");
const distDir = join(pkgDir, "dist");

const TARGETS = ["web", "packages", "scripts", "content"];

const contentDir = join(rootDir, "content");
const mdxShadowDir = join(contentDir, ".mdx-deps");

// Dep-cruiser has no MDX parser (js/ts/vue/svelte/coffee only). Regex-extract
// every top-level ESM `import`/`export … from` specifier from every .mdx file
// in `content/` and write a shadow `.ts` next to a mirrored path at
// `content/.mdx-deps/…`. Each shadow contains side-effect imports for the
// specifiers found, so dep-cruiser traverses them like any other TS file.
function walkMdx(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".mdx-deps") continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkMdx(abs));
    else if (entry.isFile() && entry.name.endsWith(".mdx")) out.push(abs);
  }
  return out;
}

const IMPORT_REGEXES = [
  /^import\s+(?:type\s+)?[\s\S]*?\s+from\s+["']([^"']+)["']\s*;?$/gm,
  /^import\s+["']([^"']+)["']\s*;?$/gm,
  /^export\s+[\s\S]*?\s+from\s+["']([^"']+)["']\s*;?$/gm,
];

// MDX authors import images/pdfs/fonts alongside code. Dep-cruiser's resolver
// can't follow non-code extensions, so skip them in the shadow.
const MEDIA_EXT =
  /\.(png|jpe?g|svg|gif|webp|avif|mp4|webm|mp3|ogg|pdf|woff2?)$/i;

function extractImportSpecifiers(src: string): string[] {
  const specs: string[] = [];
  for (const re of IMPORT_REGEXES) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src)) !== null) specs.push(m[1]!);
  }
  return specs;
}

function rewriteSpecifier(
  mdxAbsPath: string,
  shadowAbsPath: string,
  spec: string,
): string | null {
  if (MEDIA_EXT.test(spec)) return null;
  if (!spec.startsWith("./") && !spec.startsWith("../")) return spec;
  // Resolve relative-to-original, then re-base to the shadow's directory so
  // the shadow .ts resolves through the same target as the original mdx did.
  const target = resolve(dirname(mdxAbsPath), spec);
  const rebased = relative(dirname(shadowAbsPath), target);
  return rebased.startsWith(".") ? rebased : `./${rebased}`;
}

function stageMdxImports(): number {
  rmSync(mdxShadowDir, { recursive: true, force: true });
  let count = 0;
  for (const mdxPath of walkMdx(contentDir)) {
    const rawSpecs = extractImportSpecifiers(readFileSync(mdxPath, "utf8"));
    if (rawSpecs.length === 0) continue;
    const rel = relative(contentDir, mdxPath);
    const shadowPath = join(mdxShadowDir, `${rel}.ts`);
    const specs = rawSpecs
      .map((s) => rewriteSpecifier(mdxPath, shadowPath, s))
      .filter((s): s is string => s !== null);
    if (specs.length === 0) continue;
    mkdirSync(dirname(shadowPath), { recursive: true });
    writeFileSync(
      shadowPath,
      `${specs.map((s) => `import ${JSON.stringify(s)};`).join("\n")}\n`,
    );
    count++;
  }
  return count;
}

const EXTENSIONS: Record<string, string> = {
  dot: "dot",
  html: "html",
  json: "json",
  mermaid: "mmd",
};

const MERMAID_CDN =
  "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Strip the `.ts` suffix we added to mdx shadow files so the graph shows
// `body.en.mdx` instead of `body.en.mdx.ts`.
function cleanMdxLabels(mermaid: string): string {
  return mermaid.replace(/\.mdx\.ts/g, ".mdx");
}

function writeMermaidViewer(mmdPath: string, title: string): string {
  const htmlPath = mmdPath.replace(/\.mmd$/, ".html");
  const cleaned = cleanMdxLabels(readFileSync(mmdPath, "utf8"));
  writeFileSync(mmdPath, cleaned);
  const source = escapeHtml(cleaned);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>dep-graph · ${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; padding: 16px; font-family: ui-sans-serif, system-ui, sans-serif; }
  svg { max-width: none !important; height: auto; }
  pre.mermaid { font-size: 11px; }
</style>
</head>
<body>
<pre class="mermaid">
${source}
</pre>
<script type="module">
  import mermaid from "${MERMAID_CDN}";
  mermaid.initialize({
    startOnLoad: true,
    maxTextSize: 10_000_000,
    maxEdges: 100_000,
    flowchart: { useMaxWidth: false },
    securityLevel: "loose",
  });
</script>
</body>
</html>
`;
  writeFileSync(htmlPath, html);
  return htmlPath;
}

type OutputType = keyof typeof EXTENSIONS;

interface PresetModule {
  default: unknown;
  outputs: ReadonlyArray<OutputType>;
  collapse?: string;
}

// Resolve the real CLI entry (skipping the pnpm shell shim) so we can hand it
// to `node --import tsx` and get TypeScript config loading for free.
// dependency-cruiser's `exports` map doesn't expose the bin or package.json,
// so resolve its ESM main via `import.meta.resolve` and walk up to the pkg root.
async function findDepcruiseCli(): Promise<string> {
  const mainUrl = import.meta.resolve("dependency-cruiser");
  let dir = dirname(fileURLToPath(mainUrl));
  while (!existsSync(join(dir, "package.json"))) {
    const parent = dirname(dir);
    if (parent === dir)
      throw new Error("dependency-cruiser package root not found");
    dir = parent;
  }
  return join(dir, "bin/dependency-cruiser.mjs");
}
const depcruiseCli = await findDepcruiseCli();

function listPresets(): string[] {
  return readdirSync(configsDir)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => f.slice(0, -3));
}

function presetPath(name: string): string {
  const p = join(configsDir, `${name}.ts`);
  if (!existsSync(p))
    throw new Error(
      `preset "${name}" not found. available: ${listPresets().join(", ")}`,
    );
  return p;
}

async function loadPreset(name: string): Promise<{
  configPath: string;
  outputs: ReadonlyArray<OutputType>;
  collapse?: string;
}> {
  const configPath = presetPath(name);
  const mod = (await import(pathToFileURL(configPath).href)) as PresetModule;
  return { configPath, outputs: mod.outputs, collapse: mod.collapse };
}

function depcruise(
  configPath: string,
  outputArgs: string[],
  outFile?: string,
): Promise<number> {
  const args = ["--config", configPath, ...outputArgs];
  if (outFile) args.push("--output-to", outFile);
  args.push(...TARGETS);

  logger.debug({ cwd: rootDir, args }, "spawning depcruise");
  return new Promise((res) => {
    const child = spawn(
      process.execPath,
      ["--import", "tsx", depcruiseCli, ...args],
      { cwd: rootDir, stdio: "inherit" },
    );
    child.on("error", (err) => {
      logger.error({ err }, "depcruise spawn failed");
      res(1);
    });
    child.on("exit", (code) => res(code ?? 1));
  });
}

async function generate(name: string): Promise<number> {
  const { configPath, outputs, collapse } = await loadPreset(name);
  mkdirSync(distDir, { recursive: true });
  const collapseArgs = collapse ? ["--collapse", collapse] : [];
  const files = outputs.map((type) =>
    join(distDir, `${name}.${EXTENSIONS[type]}`),
  );
  logger.info({ preset: name, outputs: files }, "generating preset outputs");
  const codes = await Promise.all(
    outputs.map((type, i) =>
      depcruise(
        configPath,
        ["--output-type", type, ...collapseArgs],
        files[i]!,
      ),
    ),
  );
  for (let i = 0; i < outputs.length; i++) {
    if (outputs[i] === "mermaid") {
      const htmlPath = writeMermaidViewer(files[i]!, name);
      logger.info({ htmlPath }, "wrote mermaid viewer");
    }
  }
  return Math.max(...codes);
}

async function validate(name: string): Promise<number> {
  const { configPath } = await loadPreset(name);
  logger.info({ preset: name, configPath }, "validating dependency rules");
  return depcruise(configPath, []);
}

async function main(): Promise<number> {
  const mdxCount = stageMdxImports();
  logger.info({ count: mdxCount }, "staged mdx import shadows");

  const [cmd, ...rest] = process.argv.slice(2);

  if (!cmd || cmd === "all") {
    const codes: number[] = [];
    for (const name of listPresets()) codes.push(await generate(name));
    return Math.max(...codes);
  }
  if (cmd === "validate") {
    return validate(rest[0] ?? "full");
  }
  if (listPresets().includes(cmd)) {
    return generate(cmd);
  }
  logger.error(
    { cmd, available: ["all", "validate", ...listPresets()] },
    "unknown command",
  );
  return 1;
}

main().then((code) => process.exit(code));
