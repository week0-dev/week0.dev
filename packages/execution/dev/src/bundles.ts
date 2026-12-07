// Browser-side JDK tarball → WASI preopen tree. Lifted from web/src/lib/
// bundles/ (~50 LOC, zero churn). Staying self-contained keeps this dev
// harness independent of the web app's module graph.

import type { FsNode } from "@week0/execution";

export type TarFile = { path: string; bytes: Uint8Array };

const decoder = new TextDecoder("utf-8");

function readString(block: Uint8Array, offset: number, length: number): string {
  const slice = block.subarray(offset, offset + length);
  let end = slice.indexOf(0);
  if (end < 0) end = slice.length;
  return decoder.decode(slice.subarray(0, end));
}

function readOctal(block: Uint8Array, offset: number, length: number): number {
  const s = readString(block, offset, length).trim();
  return s ? parseInt(s, 8) : 0;
}

export function parseTar(bytes: Uint8Array): TarFile[] {
  const files: TarFile[] = [];
  let offset = 0;
  while (offset + 512 <= bytes.length) {
    const header = bytes.subarray(offset, offset + 512);
    let allZero = true;
    for (let i = 0; i < 512; i++) {
      if (header[i] !== 0) {
        allZero = false;
        break;
      }
    }
    if (allZero) break;
    const name = readString(header, 0, 100);
    const size = readOctal(header, 124, 12);
    const typeflag = String.fromCharCode(header[156] || 0x30);
    const prefix = readString(header, 345, 155);
    const p = prefix ? `${prefix}/${name}` : name;
    offset += 512;
    if (typeflag === "0" || typeflag === "\0") {
      files.push({
        path: p,
        bytes: new Uint8Array(bytes.subarray(offset, offset + size)),
      });
    }
    offset += Math.ceil(size / 512) * 512;
  }
  return files;
}

export async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Response(
    new Blob([bytes as BlobPart])
      .stream()
      .pipeThrough(new DecompressionStream("gzip")),
  );
  return new Uint8Array(await stream.arrayBuffer());
}

type DirData = { dir: Record<string, FsNode> };
function emptyDir(): DirData {
  return { dir: {} };
}

export function buildPreopenTree(files: TarFile[]): DirData {
  const root = emptyDir();
  for (const { path, bytes } of files) {
    const parts = path.split("/").filter(Boolean);
    if (parts.length === 0) continue;
    let node: DirData = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i];
      const existing = node.dir[seg];
      if (existing && "dir" in existing) {
        node = existing;
      } else {
        const next = emptyDir();
        node.dir[seg] = next;
        node = next;
      }
    }
    const leaf = parts[parts.length - 1];
    node.dir[leaf] = { source: bytes };
  }
  return root;
}
