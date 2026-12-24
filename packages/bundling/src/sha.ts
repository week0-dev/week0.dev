// Content-addressing primitives for the upload pipeline.
//
// Every bundle is identified by the short sha256 (12 hex chars) of its
// canonical bytes:
//
//   - `teavm`: sha over all of TEAVM_FILES. Every file is served from an
//     immutable sha-keyed URL, so a change to any of them (e.g. only the
//     JS glue) has to produce a new sha.
//   - `ristretto`: sha of sorted-concat of `dist/` (same logic as the
//     previous `computePinFromDist` - stable across jco ordering).
//   - `jdk` / `practice-field`: sha of `bundle.tar.gz`.
//
// Short enough to be ergonomic in URLs / admin UIs, long enough that
// collisions in practice are impossible.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SHA_LENGTH = 12;

export function shortShaOfBytes(bytes: Uint8Array | Buffer): string {
  return createHash("sha256").update(bytes).digest("hex").slice(0, SHA_LENGTH);
}

function shortShaOfFile(path: string): string {
  return shortShaOfBytes(readFileSync(path));
}

/** Sha over a fixed set of files in `dir`, fed as `<name>\0<bytes>` in
 *  sorted name order. Throws if any file is missing. */
export function shortShaOfFiles(dir: string, names: readonly string[]): string {
  const hasher = createHash("sha256");
  for (const name of [...names].sort()) {
    hasher.update(name);
    hasher.update(Buffer.from([0]));
    hasher.update(readFileSync(join(dir, name)));
  }
  return hasher.digest("hex").slice(0, SHA_LENGTH);
}

/** Compute the sha of a directory's contents by:
 *   1. enumerate every regular file under `dir` (recursive).
 *   2. sort the relative paths.
 *   3. feed `<relPath>\0<fileBytes>` into one running sha256.
 *
 *  Stable across filesystem readdir ordering. Used for ristretto,
 *  whose `dist/` carries several cores + a JS shim; any single file's
 *  sha would be unstable across jco dep bumps.
 */
export function shortShaOfDir(dir: string): string {
  const hasher = createHash("sha256");
  const files: string[] = [];
  const walk = (sub: string): void => {
    for (const ent of readdirSync(join(dir, sub), { withFileTypes: true })) {
      const rel = sub ? `${sub}/${ent.name}` : ent.name;
      if (ent.isDirectory()) walk(rel);
      else if (ent.isFile()) files.push(rel);
    }
  };
  walk("");
  files.sort();
  for (const rel of files) {
    hasher.update(rel);
    hasher.update(Buffer.from([0]));
    const full = join(dir, rel);
    if (!statSync(full).isFile()) continue;
    hasher.update(readFileSync(full));
  }
  return hasher.digest("hex").slice(0, SHA_LENGTH);
}
