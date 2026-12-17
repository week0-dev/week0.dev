import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import type { Plugin } from "vite";

const QUERY = "?week0-binary";
const VIRTUAL_PREFIX = "\0virtual:binary-inline:";

/** Imports ending in `?binary` resolve to a virtual module whose default
 * export is a base64 data URL. Lets code in `@week0/og` (and anywhere
 * else that needs raw bytes at render time) read fonts and wasm with
 * `fetch(importedUrl).then(r => r.arrayBuffer())` - works identically
 * in dev-server and prod-Worker contexts because data: URLs have no
 * origin dependency.
 *
 * Vite's built-in `?url` resolves to `/@fs/…` which SSR fetch can't
 * reach; `?inline` is undocumented for arbitrary binaries. This plugin
 * is the minimum we need to bridge the gap. */
export function binaryInline(): Plugin {
  return {
    name: "binary-inline",
    enforce: "pre",
    async resolveId(source, importer) {
      if (!source.endsWith(QUERY)) return;
      const bare = source.slice(0, -QUERY.length);
      // Delegate to Vite's full resolver so `@scope/pkg/file.woff`
      // style specs land on the same path Vite would pick for a normal
      // import - handles pnpm's symlink-based resolution transparently.
      const resolved = await this.resolve(bare, importer, {
        skipSelf: true,
      });
      if (!resolved) return;
      return VIRTUAL_PREFIX + resolved.id;
    },
    async load(id) {
      if (!id.startsWith(VIRTUAL_PREFIX)) return;
      const filepath = id.slice(VIRTUAL_PREFIX.length);
      const data = await readFile(filepath);
      const base64 = data.toString("base64");
      const mime = mimeFor(filepath);
      return `export default ${JSON.stringify(`data:${mime};base64,${base64}`)};`;
    },
  };
}

function mimeFor(filepath: string): string {
  switch (extname(filepath).toLowerCase()) {
    case ".woff2":
      return "font/woff2";
    case ".woff":
      return "font/woff";
    case ".ttf":
      return "font/ttf";
    case ".otf":
      return "font/otf";
    case ".wasm":
      return "application/wasm";
    case ".svg":
      return "image/svg+xml";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".webp":
      return "image/webp";
    default:
      return "application/octet-stream";
  }
}
