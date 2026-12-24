// Table: bundles - content-addressed binary blobs keyed by (kind, sha, file).
//
// Replaces web/src/lib/bundles/cache.ts + fetch.ts. IDB first; network
// fetch on miss; write-through on success. In-flight dedup via a
// module-scoped Map so two concurrent callers share one fetch.
//
// Callable from main-thread and Service Worker contexts - both see the
// same IDB origin, and db.ts opens indexedDB the same way either way.
// When the SW handler calls getBundleFile() on its own request, its
// internal fetch() bypasses the SW (standard behavior - prevents loops).

import type { BundleKind } from "@week0/kv/keys";
import { withDb } from "./db";
import { fetchThrough, type FetchThroughOpts } from "./fetch-through";
import type { BundleRow } from "./schema";

export type FetchOpts = {
  onProgress?: FetchThroughOpts["onProgress"];
  // Network priority hint. Background prefetch sets "low"; route loader
  // and SW interception set "high". Default "auto" lets the browser
  // decide.
  priority?: FetchThroughOpts["priority"];
};

// Content-addressed endpoint shape defined by phase 00's route layer.
// Kept here as a single source of truth so the SW handler and the
// main-thread cache hit the same URL for the same (kind, sha, file).
export function bundleUrl(kind: BundleKind, sha: string, file: string): string {
  return `/api/bundles/${encodeURIComponent(kind)}/${encodeURIComponent(sha)}/${encodeURIComponent(file)}`;
}

// Hard-coded mime map - small enough to live inline. If the set grows
// past ~10 entries, factor into @week0/kv/keys alongside BUNDLE_METADATA.
const MIME_BY_EXT: Record<string, string> = {
  wasm: "application/wasm",
  "wasm.gz": "application/wasm",
  "bin.gz": "application/octet-stream",
  "tar.gz": "application/gzip",
  json: "application/json",
  js: "text/javascript",
};

function mimeForFile(file: string, fallback: string): string {
  // Longest-suffix wins so "bundle.tar.gz" picks "tar.gz" over "gz".
  const exts = Object.keys(MIME_BY_EXT).sort((a, b) => b.length - a.length);

  for (const ext of exts) {
    if (file.endsWith(`.${ext}`)) {
      const v = MIME_BY_EXT[ext];
      if (v) return v;
    }
  }

  return fallback;
}

type InflightKey = string;
function keyFor(kind: BundleKind, sha: string, file: string): InflightKey {
  return `${kind}:${sha}:${file}`;
}

// Module-scoped dedup. A "low" caller already in flight blocks a
// "high" caller from reissuing - the in-flight fetch keeps going at
// its original priority and the "high" caller joins the same Promise.
// The subsequent IDB read is cheap so the delta is small; revisit if
// traces show it mattering.
const inflight = new Map<InflightKey, Promise<BundleRow>>();

async function readFromDb(
  kind: BundleKind,
  sha: string,
  file: string,
): Promise<BundleRow | null> {
  return withDb((txFor) => txFor("bundles", "readonly").get([kind, sha, file]));
}

async function writeToDb(row: BundleRow): Promise<void> {
  await withDb((txFor) => txFor("bundles", "readwrite").put(row));
}

async function fetchAndStore(
  kind: BundleKind,
  sha: string,
  file: string,
  opts?: FetchOpts,
): Promise<BundleRow> {
  const url = bundleUrl(kind, sha, file);
  const { bytes, mime: headerMime } = await fetchThrough(url, {
    onProgress: opts?.onProgress,
    priority: opts?.priority,
  });
  const row: BundleRow = {
    kind,
    sha,
    file,
    bytes,
    mime: mimeForFile(file, headerMime),
    storedAt: Date.now(),
    sizeBytes: bytes.byteLength,
  };
  try {
    await writeToDb(row);
  } catch (err) {
    // Non-fatal: current session still gets the bytes; next session
    // re-fetches. Matches the behavior of the old cache.ts.
    if (typeof console !== "undefined") {
      console.warn("[@week0/offline] bundle write failed", err);
    }
  }
  return row;
}

// Fetch (IDB → network) a single file within a bundle. The SW's
// /api/bundles/<kind>/<sha>/<file> handler calls this; main-thread
// code calls `getBundle()` for the bundle.tar.gz shape it expects.
export async function getBundleFile(
  kind: BundleKind,
  sha: string,
  file: string,
  opts?: FetchOpts,
): Promise<{ bytes: Uint8Array; mime: string }> {
  // Graceful in SSR / Node: no IDB, so skip straight to a fetch.
  // Never caches, but keeps `getBundleFile` callable where it needs to
  // be a plain network operation (tests, server-side renders).
  if (typeof indexedDB === "undefined") {
    const url = bundleUrl(kind, sha, file);
    const { bytes, mime } = await fetchThrough(url, {
      onProgress: opts?.onProgress,
      priority: opts?.priority,
    });
    return { bytes, mime: mimeForFile(file, mime) };
  }

  const cached = await readFromDb(kind, sha, file);
  if (cached) {
    return { bytes: cached.bytes, mime: cached.mime };
  }

  const k = keyFor(kind, sha, file);
  const existing = inflight.get(k);
  if (existing) {
    const row = await existing;
    return { bytes: row.bytes, mime: row.mime };
  }
  const p = fetchAndStore(kind, sha, file, opts);
  inflight.set(k, p);
  // Drop on both resolution and rejection - a rejected entry would
  // poison the dedup map on transient network errors.
  p.finally(() => {
    if (inflight.get(k) === p) inflight.delete(k);
  });
  const row = await p;
  return { bytes: row.bytes, mime: row.mime };
}

// Convenience for bundles served as a single `bundle.tar.gz`
// (jdk, practice-field). Wraps getBundleFile with the file name
// those bundles use.
export async function getBundle(
  kind: BundleKind,
  sha: string,
  opts?: FetchOpts,
): Promise<Uint8Array> {
  const { bytes } = await getBundleFile(kind, sha, "bundle.tar.gz", opts);
  return bytes;
}

export async function listBundles(): Promise<
  Array<{ kind: BundleKind; sha: string; file: string; sizeBytes: number }>
> {
  if (typeof indexedDB === "undefined") return [];

  const rows = await withDb((txFor) => txFor("bundles", "readonly").list());

  return rows.map((r) => ({
    kind: r.kind,
    sha: r.sha,
    file: r.file,
    sizeBytes: r.sizeBytes,
  }));
}

// Deletes every file row for a (kind, sha) pair. Enumerates the
// store because IDB doesn't support prefix delete across composite
// keys without an index; the file count per sha is small (handful).
export async function deleteBundle(
  kind: BundleKind,
  sha: string,
): Promise<void> {
  if (typeof indexedDB === "undefined") return;

  await withDb(async (txFor) => {
    const tx = txFor("bundles", "readwrite");
    const rows = await tx.list();

    for (const r of rows) {
      if (r.kind === kind && r.sha === sha) {
        await tx.delete([r.kind, r.sha, r.file]);
      }
    }
  });
}

export async function totalBundleBytes(): Promise<number> {
  if (typeof indexedDB === "undefined") return 0;

  const rows = await withDb((txFor) => txFor("bundles", "readonly").list());

  return rows.reduce((sum, r) => sum + r.sizeBytes, 0);
}
