// Walk a jmod (or jar), strip every classfile to its signature slice,
// and emit TeaVM's TLV classlib blob:
//
//   [u16 name_len][name_bytes][u32 content_len][class_bytes] × N
//   gzip(the whole thing)
//
// The TLV format is TeaVM's own compile classlib layout - concatenating
// two valid blobs yields a valid blob, so this output composes with
// `compile-classlib-teavm.bin` to extend teavm-javac's classpath.
//
// Not reusable yet by anything other than the JDK - later phases add a
// CLI entry that plumbs this to arbitrary jmod/jar inputs.

import { spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { createGzip } from "node:zlib";
import { logger } from "@week0/logging";
import { stripClassfile, isModuleInfo } from "../classfile/strip.ts";

const log = logger.child({ scope: "bundling:build-classlib" });

export type BuildClasslibInput = {
  /** Absolute path to a jmod or jar file. jmods have a 4-byte "JM\x01\x00"
   *  prefix; `unzip` warns but tolerates it. */
  archivePath: string;
  /** Absolute path where `classlib.bin.gz` will be written. Parent
   *  directories created if needed. */
  outPath: string;
  /** Inside the archive, only entries beneath this prefix are included.
   *  jmods place classes under `classes/`. Jars normally use `""`. */
  entryPrefix: string;
};

// unzip exits 1 when it processes an archive with a non-fatal warning
// - jmods trigger this due to the 4-byte "JM\x01\x00" prefix before the
// ZIP magic. Treat 0 and 1 as success.
const UNZIP_OK = (status: number | null) => status === 0 || status === 1;

/** List every entry path in a jmod/jar via `unzip -Z1`. */
function listEntries(archivePath: string): string[] {
  const res = spawnSync("unzip", ["-Z1", archivePath], {
    encoding: "utf-8",
  });
  if (!UNZIP_OK(res.status)) {
    throw new Error(`unzip -Z1 failed (${res.status}): ${res.stderr}`);
  }
  return res.stdout.split("\n").filter(Boolean);
}

/** Read one entry's bytes via `unzip -p`. */
function readEntry(archivePath: string, entryPath: string): Uint8Array {
  const res = spawnSync("unzip", ["-p", archivePath, entryPath], {
    encoding: "buffer",
    maxBuffer: 128 * 1024 * 1024,
  });
  if (!UNZIP_OK(res.status)) {
    throw new Error(
      `unzip -p ${entryPath} failed (${res.status}): ${res.stderr.toString()}`,
    );
  }
  return new Uint8Array(
    res.stdout.buffer,
    res.stdout.byteOffset,
    res.stdout.byteLength,
  );
}

/** Encode `[u16 name_len][name_utf8][u32 content_len][content]` into a
 *  fresh Uint8Array. */
function encodeTlv(name: string, content: Uint8Array): Uint8Array {
  const nameBytes = new TextEncoder().encode(name);
  const out = new Uint8Array(2 + nameBytes.length + 4 + content.length);
  out[0] = (nameBytes.length >> 8) & 0xff;
  out[1] = nameBytes.length & 0xff;
  out.set(nameBytes, 2);
  const lenAt = 2 + nameBytes.length;
  out[lenAt] = (content.length >>> 24) & 0xff;
  out[lenAt + 1] = (content.length >>> 16) & 0xff;
  out[lenAt + 2] = (content.length >>> 8) & 0xff;
  out[lenAt + 3] = content.length & 0xff;
  out.set(content, lenAt + 4);
  return out;
}

export async function buildClasslib(input: BuildClasslibInput): Promise<void> {
  if (!existsSync(input.archivePath)) {
    throw new Error(`missing archive: ${input.archivePath}`);
  }
  mkdirSync(dirname(input.outPath), { recursive: true });

  const entries = listEntries(input.archivePath);
  const classEntries = entries.filter(
    (e) => e.startsWith(input.entryPrefix) && e.endsWith(".class"),
  );
  log.info(`  ${classEntries.length} .class entries in ${input.archivePath}`);

  const chunks: Uint8Array[] = [];
  let kept = 0;
  let skipped = 0;
  let totalIn = 0;
  let totalOut = 0;
  for (const entry of classEntries) {
    const bytes = readEntry(input.archivePath, entry);
    totalIn += bytes.length;
    if (isModuleInfo(bytes)) {
      skipped++;
      continue;
    }
    let stripped: Uint8Array;
    try {
      stripped = stripClassfile(bytes);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`strip failed on ${entry}: ${msg}`);
    }
    // `classes/java/util/Scanner.class` → `java/util/Scanner.class`.
    const internalPath = entry.slice(input.entryPrefix.length);
    chunks.push(encodeTlv(internalPath, stripped));
    totalOut += stripped.length;
    kept++;
  }

  const total = chunks.reduce((n, c) => n + c.length, 0);
  const flat = new Uint8Array(total);
  let w = 0;
  for (const c of chunks) {
    flat.set(c, w);
    w += c.length;
  }

  log.info(
    `  kept ${kept}, skipped ${skipped} (${(totalIn / 1024 / 1024).toFixed(1)} MB → ${(totalOut / 1024 / 1024).toFixed(1)} MB stripped, ${(total / 1024 / 1024).toFixed(1)} MB TLV)`,
  );

  await pipeline(
    Readable.from([Buffer.from(flat)]),
    createGzip({ level: 9 }),
    createWriteStream(input.outPath),
  );
  const outSize = statSync(input.outPath).size;
  log.info(`  ${input.outPath} = ${(outSize / 1024).toFixed(0)} KB gzipped`);
}
