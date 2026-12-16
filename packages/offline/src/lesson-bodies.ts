// Table: lesson_bodies — one row per (lessonId, locale) packing body +
// deferred chunks + binary assets. Secondary store `url_index` is
// written in the same atomic transaction so the SW fetch handler can
// point-lookup URLs without scanning every lesson row.
//
// Wave 5 wires the prefetcher and the SW route to call these; this
// wave only ships the typed API.

import { withMultiTx } from "./db";
import { fetchThrough, type FetchThroughOpts } from "./fetch-through";
import type { LessonBodyRow, UrlIndexRow } from "./schema";

export type EnsureLessonUrls = {
  bodyChunkUrl: string;
  deferredChunkUrls: readonly string[];
  assetUrls: readonly string[];
};

export type EnsureLessonOpts = {
  onProgress?: FetchThroughOpts["onProgress"];
  priority?: FetchThroughOpts["priority"];
};

// Fetch every URL in `urls` concurrently and pack them into one
// lesson_bodies row keyed by (lessonId, locale). Idempotent — a
// second call overwrites the row and refreshes the url_index entries.
//
// Wave 5's prefetcher is the primary caller. The service worker
// doesn't call this directly — it only reads.
export async function ensureLessonCached(
  lessonId: string,
  locale: string,
  urls: EnsureLessonUrls,
  opts?: EnsureLessonOpts,
): Promise<LessonBodyRow> {
  const sharedOpts: FetchThroughOpts = {
    onProgress: opts?.onProgress,
    priority: opts?.priority,
  };

  const [body, deferredPairs, assetPairs] = await Promise.all([
    fetchThrough(urls.bodyChunkUrl, sharedOpts),
    Promise.all(
      urls.deferredChunkUrls.map(async (url) => {
        const { bytes } = await fetchThrough(url, sharedOpts);
        return [url, bytes] as const;
      }),
    ),
    Promise.all(
      urls.assetUrls.map(async (url) => {
        const { bytes, mime } = await fetchThrough(url, sharedOpts);
        return [url, { bytes, mime }] as const;
      }),
    ),
  ]);

  const deferredChunks: Record<string, Uint8Array> = {};
  for (const [url, bytes] of deferredPairs) {
    deferredChunks[url] = bytes;
  }
  const assets: Record<string, { bytes: Uint8Array; mime: string }> = {};
  for (const [url, payload] of assetPairs) {
    assets[url] = payload;
  }

  let sizeBytes = body.bytes.byteLength;
  for (const b of Object.values(deferredChunks)) sizeBytes += b.byteLength;
  for (const a of Object.values(assets)) sizeBytes += a.bytes.byteLength;

  const row: LessonBodyRow = {
    lessonId,
    locale,
    bodyChunkUrl: urls.bodyChunkUrl,
    bodyChunkBytes: body.bytes,
    deferredChunks,
    assets,
    storedAt: Date.now(),
    sizeBytes,
  };

  // Atomic write of the row + every url_index entry. If any put
  // fails the whole transaction aborts — no partial state.
  await withMultiTx(
    ["lesson_bodies", "url_index"],
    "readwrite",
    async (storeFor) => {
      const bodies = storeFor("lesson_bodies");
      const urlIdx = storeFor("url_index");
      // Drop any stale url_index rows a previous row owned. Scanning
      // the whole url_index store is O(n) but n is small (a few rows
      // per lesson × total cached lessons) and this only runs on
      // re-cache paths.
      const existingIdx = await urlIdx.list();
      for (const idx of existingIdx) {
        if (idx.lessonId === lessonId && idx.locale === locale) {
          await urlIdx.delete(idx.url);
        }
      }
      await bodies.put(row);
      const bodyIdx: UrlIndexRow = {
        url: urls.bodyChunkUrl,
        lessonId,
        locale,
        category: "body",
        mime: body.mime,
      };
      await urlIdx.put(bodyIdx);
      for (const url of Object.keys(deferredChunks)) {
        await urlIdx.put({
          url,
          lessonId,
          locale,
          category: "deferred",
          // Deferred chunks are JS modules served by Vite. We don't
          // store the per-chunk mime (the response header gave us one
          // but fetchThrough dropped it when it returned just bytes
          // in the deferred pair). Hard-code application/javascript —
          // the SW handler uses this to synthesize a Response.
          mime: "application/javascript",
        });
      }
      for (const [url, payload] of Object.entries(assets)) {
        await urlIdx.put({
          url,
          lessonId,
          locale,
          category: "asset",
          mime: payload.mime,
        });
      }
    },
  );
  return row;
}

// SW's O(log n) entry point. Look up a URL, then read the lesson row
// and return the matching bytes + mime. Returns null if the URL
// isn't in any cached lesson.
export async function findByUrl(
  url: string,
): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (typeof indexedDB === "undefined") return null;
  return withMultiTx(
    ["lesson_bodies", "url_index"],
    "readonly",
    async (storeFor) => {
      const idx = await storeFor("url_index").get(url);
      if (!idx) return null;
      const row = await storeFor("lesson_bodies").get([
        idx.lessonId,
        idx.locale,
      ]);
      if (!row) return null;
      switch (idx.category) {
        case "body":
          return { bytes: row.bodyChunkBytes, mime: idx.mime };
        case "deferred": {
          const bytes = row.deferredChunks[url];
          if (!bytes) return null;
          return { bytes, mime: idx.mime };
        }
        case "asset": {
          const payload = row.assets[url];
          if (!payload) return null;
          return { bytes: payload.bytes, mime: payload.mime };
        }
      }
    },
  );
}

export async function getLessonBody(
  lessonId: string,
  locale: string,
): Promise<LessonBodyRow | null> {
  if (typeof indexedDB === "undefined") return null;
  return withMultiTx(["lesson_bodies"], "readonly", (storeFor) =>
    storeFor("lesson_bodies").get([lessonId, locale]),
  );
}

export async function listCachedLessons(): Promise<
  Array<{
    lessonId: string;
    locale: string;
    sizeBytes: number;
    storedAt: number;
  }>
> {
  if (typeof indexedDB === "undefined") return [];
  const rows = await withMultiTx(["lesson_bodies"], "readonly", (storeFor) =>
    storeFor("lesson_bodies").list(),
  );
  return rows.map((r) => ({
    lessonId: r.lessonId,
    locale: r.locale,
    sizeBytes: r.sizeBytes,
    storedAt: r.storedAt,
  }));
}

export async function deleteLessonBody(
  lessonId: string,
  locale: string,
): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await withMultiTx(
    ["lesson_bodies", "url_index"],
    "readwrite",
    async (storeFor) => {
      const urlIdx = storeFor("url_index");
      const existing = await urlIdx.list();
      for (const idx of existing) {
        if (idx.lessonId === lessonId && idx.locale === locale) {
          await urlIdx.delete(idx.url);
        }
      }
      await storeFor("lesson_bodies").delete([lessonId, locale]);
    },
  );
}

export async function totalLessonBytes(): Promise<number> {
  if (typeof indexedDB === "undefined") return 0;
  const rows = await withMultiTx(["lesson_bodies"], "readonly", (storeFor) =>
    storeFor("lesson_bodies").list(),
  );
  return rows.reduce((sum, r) => sum + r.sizeBytes, 0);
}
