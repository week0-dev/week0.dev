// Browser-side tar + gunzip + preopen-tree helpers. Duplicated from
// `@week0/execution/bundle` to avoid a dep cycle (execution already
// depends on bundling; bundling can't import back without circularity).
// The ustar format is stable and the implementation is ~80 lines, so
// the duplication cost is low relative to the value of keeping
// bundling leaf-ish.
//
// `FsNode` is structurally identical to execution's definition; any
// `BundlePreopen` produced here is accepted by execution's `Providers`
// shape by duck typing (same pattern `BundleProvider.toExecutionProviders`
// uses to produce the `Providers` return shape).

export type FsNode = { source: Uint8Array } | { dir: Record<string, FsNode> };

export type BundlePreopen = {
  mountPath: string;
  classpath: string[];
  tree: FsNode;
};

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
  if (!s) return 0;
  return parseInt(s, 8);
}

export function parseTar(bytes: Uint8Array): TarFile[] {
  const files: TarFile[] = [];
  let offset = 0;
  while (offset + 512 <= bytes.length) {
    const header = bytes.subarray(offset, offset + 512);

    // Two consecutive zero blocks terminate the archive.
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
    const path = prefix ? `${prefix}/${name}` : name;

    offset += 512;

    if (typeflag === "0" || typeflag === "\0") {
      const data = bytes.subarray(offset, offset + size);
      files.push({ path, bytes: new Uint8Array(data) });
    }

    offset += Math.ceil(size / 512) * 512;
  }
  return files;
}

export async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("DecompressionStream is not available in this environment");
  }
  const stream = new Response(
    new Blob([bytes as BlobPart])
      .stream()
      .pipeThrough(new DecompressionStream("gzip")),
  );
  const buf = await stream.arrayBuffer();
  return new Uint8Array(buf);
}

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
