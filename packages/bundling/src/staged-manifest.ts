// `web/.cache/bundles/staged-manifest.json` is the disk-committed
// manifest Node-side tests + the Node fixtures layer read instead of
// the old `*_PIN` constants. Each stage-* command writes its kind's
// sha in; `bundle-local` writes all five at once.
//
// Shape:
//   {
//     "teavm": "<sha12>",
//     "ristretto": "<sha12>",
//     "jdk": "<sha12>",
//     "wpilib": "<sha12>",
//     "practice-field": "<sha12>"
//   }
//
// Missing kinds are allowed on partial stages (CI's stage-teavm +
// stage-ristretto don't touch jdk/wpilib/practice-field).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { BUNDLE_KINDS, type BundleKind } from "@week0/kv/keys";
import { stagedManifestPath } from "./paths.ts";

export type StagedManifest = Partial<Record<BundleKind, string>>;

export function readStagedManifest(): StagedManifest {
  const path = stagedManifestPath();
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, "utf8")) as StagedManifest;
  } catch {
    return {};
  }
}

export function writeStagedManifest(manifest: StagedManifest): void {
  const path = stagedManifestPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(manifest, null, 2) + "\n");
}

/** Merge new kinds into whatever's on disk — stage-* commands call
 *  this instead of clobbering the whole file so a `just bundle-local`
 *  that only re-stages one kind doesn't wipe the others. */
export function writeStagedManifestEntry(
  entries: Partial<Record<BundleKind, string>>,
): void {
  const current = readStagedManifest();
  const next: StagedManifest = { ...current };
  for (const kind of BUNDLE_KINDS) {
    const sha = entries[kind];
    if (sha) next[kind] = sha;
  }
  writeStagedManifest(next);
}
