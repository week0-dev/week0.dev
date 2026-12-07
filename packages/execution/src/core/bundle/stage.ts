// Shape the flat {path, bytes}[] from the tar into the nested `fileData`
// tree preview2-shim's InMemoryFilesystemAdapter expects. The tree is a
// plain value — callers hand it to `new WASIShim({ browserFilesystem: {
// preopens: { [mountPath]: tree } } })` so each shim instance owns an
// isolated filesystem with no module-level state to collide on.

import type { FsNode } from "../types";
import type { TarFile } from "./tar";

export type { FsNode };

type FileData = Extract<FsNode, { source: Uint8Array }>;
type DirData = Extract<FsNode, { dir: Record<string, FsNode> }>;

function emptyDir(): DirData {
  return { dir: {} };
}

function placeFile(root: DirData, pathParts: string[], bytes: Uint8Array) {
  let node: DirData = root;
  for (let i = 0; i < pathParts.length - 1; i++) {
    const seg = pathParts[i];
    if (!seg) continue;
    const existing = node.dir[seg];
    if (existing && "dir" in existing) {
      node = existing;
    } else {
      const next = emptyDir();
      node.dir[seg] = next;
      node = next;
    }
  }
  const leaf = pathParts[pathParts.length - 1];
  if (!leaf) return;
  node.dir[leaf] = { source: bytes };
}

export function buildPreopenTree(files: TarFile[]): DirData {
  const root = emptyDir();
  for (const { path, bytes } of files) {
    const parts = path.split("/").filter(Boolean);
    if (parts.length === 0) continue;
    placeFile(root, parts, bytes);
  }
  return root;
}
