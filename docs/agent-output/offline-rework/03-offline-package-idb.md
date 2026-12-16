# Phase 03 — `@week0/offline` package with typed IndexedDB

## Context

IndexedDB usage is spread across the app:

- `web/src/lib/bundles/cache.ts` — single-store IDB (`runtime-bundles` /
  `bundles`), untyped `Uint8Array` values keyed by `${kind}:${pin}`. Called by
  `ensureBundle()` in `web/src/lib/bundles/index.ts`.
- Recording audio — fetched fresh every page load via a server function
  returning a presigned R2 URL. Not persisted.
- Lesson bodies — rely on SW SWR caching of the JS chunk by URL. Works until SW
  eviction.

We want a single typed wrapper in `packages/offline/` with strictly defined
tables. Treat IndexedDB like SQL: table name + column types + primary key +
version number per migration. Every consumer imports a narrow API
(`bundles.get(kind, sha)`, `recordings.get(id)`,
`lessonBodies.get(lessonId, locale)`) and never touches the raw
`IDBObjectStore`.

Bundling, content, the recordings server function, **and the service worker**
all read/write through it. No consumer calls `indexedDB.open` directly after
this phase.

**Primary motivation for the `lesson_bodies` table:** enumeration. Walking
`caches.open('lesson-assets').keys()` and reverse-mapping URLs to lesson IDs to
answer "which lessons do I have downloaded?" is awkward. A row-per-lesson in IDB
gives us `offline.lessonBodies.list()` for free. Secondary motivation: a single
source of truth — the SW's fetch handler reads lesson-chunk bytes from IDB
directly, so there's no duplicate storage and no divergence between "cached" and
"tracked."

## End state

```
packages/offline/
├── package.json         # @week0/offline
├── tsconfig.json
└── src/
    ├── index.ts         # barrel re-exports
    ├── db.ts            # open/upgrade + typed transaction helper
    ├── schema.ts        # table definitions + version
    ├── bundles.ts       # table: bundles — binary blobs keyed by (kind, sha, file)
    ├── recordings.ts    # table: recordings — audio + events per recording id
    ├── lesson-bodies.ts # table: lesson_bodies — bundled body + deferred chunks + images per (lessonId, locale)
    ├── url-index.ts     # table: url_index — url → (lessonId, locale, category, mime) for SW lookup
    ├── prefetch.ts      # prefetchLesson/Chapter/Unit/All + startBackgroundBundlePrefetch
    └── fetch-through.ts # internal: fetch-and-store helper + in-flight dedup
```

## Schema

```ts
// packages/offline/src/schema.ts
export const DB_NAME = "week0";
export const DB_VERSION = 1;

export const TABLES = [
  "bundles",
  "recordings",
  "lesson_bodies",
  "url_index",
] as const;
export type TableName = (typeof TABLES)[number];

export type BundleRow = {
  // Primary key — content-addressed, see phase 00 bundling changes.
  kind: BundleKind; // from @week0/kv/keys
  sha: string; // short sha256, [a-f0-9]{8,32}
  bytes: Uint8Array; // gzipped bundle tarball (we gunzip on read)
  storedAt: number; // Date.now()
  sizeBytes: number; // duplicate of bytes.byteLength for fast listing
};

export type RecordingRow = {
  id: string; // sha256 hex, see @week0/db recording schema
  audioExt: "webm" | "mp4";
  audioBytes: Uint8Array; // raw compressed audio as served by R2
  eventsText: string; // JSONL
  storedAt: number;
  sizeBytes: number;
};

export type LessonBodyRow = {
  // Composite primary key via keyPath ['lessonId', 'locale'].
  lessonId: string; // "<unitSlug>/<chapterSlug>/<lessonSlug>"
  locale: string;
  // The main body chunk's URL + bytes.
  bodyChunkUrl: string;
  bodyChunkBytes: Uint8Array;
  // Every deferred chunk the body split out via <Defer> + lazy()
  // (three.js scenes, canvas sims, etc). Keyed by chunk URL → bytes.
  deferredChunks: Record<string, Uint8Array>;
  // Any lesson-referenced binary assets fetched eagerly on download
  // (images, mp3 snippets, etc). Keyed by URL → Blob bytes + mime.
  assets: Record<string, { bytes: Uint8Array; mime: string }>;
  storedAt: number;
  sizeBytes: number; // sum of body + deferred + assets
};

// Secondary store populated alongside every lesson_bodies write, so
// the SW fetch handler can do a point-lookup by URL without scanning
// every lesson row. Rebuilt from lesson_bodies on upgrade if needed.
export type UrlIndexRow = {
  url: string; // primary key
  lessonId: string;
  locale: string;
  category: "body" | "deferred" | "asset";
  mime: string;
};
```

Why lesson bodies get their own table:

- **Enumeration.** `list()` returns `{ lessonId, locale, sizeBytes, storedAt }`
  for every cached lesson — drives the OfflineModal's status glyphs directly, no
  URL reverse-mapping.
- **Single source of truth.** The SW's fetch handler for lesson-chunk URLs reads
  from this table (see phase 04). Bytes live in one place.
- **Survives SW eviction.** `navigator.storage.persist()` on IDB is stronger
  than SW cache quotas.
- **Atomic delete.** "Forget everything for lesson X" is one row drop instead of
  walking the SW cache for N URLs.
- **Per-lesson packing.** The row packs body + deferred chunks + assets together
  so downloading a lesson is "write one row," and the row carries the total size
  for UI estimates.

## File-by-file

### `src/db.ts`

Minimal typed wrapper around `IDBDatabase`:

```ts
export type Tx<K extends TableName> = {
  get(key: PrimaryKey<K>): Promise<RowOf<K> | null>;
  put(row: RowOf<K>): Promise<void>;
  delete(key: PrimaryKey<K>): Promise<void>;
  list(): Promise<RowOf<K>[]>;
  count(): Promise<number>;
};
export function withDb<T>(
  fn: (
    txFor: <K extends TableName>(
      name: K,
      mode: "readonly" | "readwrite",
    ) => Tx<K>,
  ) => Promise<T>,
): Promise<T>;
```

Opens the DB once (module-scoped `Promise<IDBDatabase>`), creates every object
store on `onupgradeneeded`, keyPath per table. Each `Tx<K>` is a thin wrapper
that wraps one `IDBTransaction` in Promise semantics. No prepared-statement
generator; writes are a direct `put()` call per row.

Migrations are driven by `DB_VERSION` + an `onupgradeneeded` switch. V1 creates
all three stores.

### `src/bundles.ts`

Public API for the bundles table. Signature mirrors today's `fetchBundleBytes()`
but reads/writes through typed table.

```ts
import type { BundleKind } from "@week0/kv/keys";

export type FetchOpts = {
  onProgress?: (received: number, total: number | null) => void;
  // Network priority hint. Background prefetch sets "low"; route loader
  // and SW interception set "high". Default "auto" lets the browser
  // decide. Modern browsers respect this at the network layer, so a
  // user-initiated "high" fetch can run alongside a "low" prefetch
  // without needing a queue abstraction.
  priority?: "low" | "high" | "auto";
};

// Key by file within a bundle so the SW handler can serve per-file
// URLs (e.g. compiler.wasm.gz, runtime.core.wasm) directly without
// needing the main thread to decompose the bundle.
export async function getBundleFile(
  kind: BundleKind,
  sha: string,
  file: string,
  opts?: FetchOpts,
): Promise<{ bytes: Uint8Array; mime: string }>;

// Convenience for bundles that are served as a single `bundle.tar.gz`
// (jdk, wpilib, practice-field). Wraps getBundleFile.
export async function getBundle(
  kind: BundleKind,
  sha: string,
  opts?: FetchOpts,
): Promise<Uint8Array>;

export async function listBundles(): Promise<
  Array<{ kind: BundleKind; sha: string; file: string; sizeBytes: number }>
>;
export async function deleteBundle(
  kind: BundleKind,
  sha: string,
): Promise<void>;
export async function totalBundleBytes(): Promise<number>;
```

**In-flight dedup.** An internal `Map<string, Promise<Row>>` keyed by
`${kind}:${sha}:${file}` ensures two concurrent calls for the same bundle file
await a single network fetch. If a `"low"` call is already in flight when a
`"high"` call arrives, the `"high"` caller joins the same Promise — the fetch
doesn't get reissued at a higher priority mid-flight, which is acceptable
because the subsequent IDB read on completion is fast. Alternative (if that
turns out to matter): on `"high"` arrival, abort the in-flight fetch via its
`AbortController` and reissue with `priority: "high"`. Default to the simpler
shape; revisit if traces show it mattering.

**Callable from both main-thread and SW context.** Both see the same IDB origin,
and `db.ts` opens `indexedDB` the same way in either environment. Phase 04 wires
the SW's `/api/bundles/*` route to call `getBundleFile()` directly; main-thread
callers (bundling's `createBrowserProviders` `bundleCache`) call `getBundle()`
for the tarball shape they expect.

Internal `fetch()` on cache miss hits the network directly — when the SW handler
calls `getBundleFile()`, its internal fetch bypasses the SW's own interception
for the same request (standard SW behavior, prevents infinite loops). When the
main thread calls it, the internal fetch goes through the SW which also calls
`getBundleFile()`; the recursive-looking IDB check is cheap and idempotent, so
there's no coordination needed.

**Replaces** `web/src/lib/bundles/cache.ts` and `web/src/lib/bundles/fetch.ts`.
Phase 00's `createBrowserProviders` `bundleCache` callback now points at
`getBundle()` from this package.

**Mime map** for per-file lookups lives in `src/bundles.ts` as a simple record —
covers `.wasm`, `.wasm.gz`, `.bin.gz`, `.tar.gz`. Small enough to hard-code; if
the set grows, factor into `@week0/kv/keys` alongside `BUNDLE_METADATA`.

### `src/recordings.ts`

The single safe entrypoint the user asked for. Returns the recording object
directly regardless of source:

```ts
export type Recording = {
  id: string;
  audioBlob: Blob; // reconstructed from bytes + mime
  audioUrl: string; // blob URL — stable for the session
  eventsText: string;
};

export async function getRecording(id: string): Promise<Recording> {
  const cached = await readFromDb(id);
  if (cached) return toRecording(cached);
  const presigned = await fetchPresignedRecording(id); // server fn
  const [audioBytes, eventsText] = await Promise.all([
    fetch(presigned.audioUrl)
      .then((r) => r.arrayBuffer())
      .then((b) => new Uint8Array(b)),
    fetch(presigned.eventsUrl).then((r) => r.text()),
  ]);
  const row: RecordingRow = {
    id,
    audioExt: presigned.audioExt,
    audioBytes,
    eventsText,
    storedAt: Date.now(),
    sizeBytes: audioBytes.byteLength + eventsText.length,
  };
  await writeToDb(row);
  return toRecording(row);
}

export async function listRecordings(): Promise<
  Array<{ id: string; sizeBytes: number }>
>;
export async function deleteRecording(id: string): Promise<void>;
```

`fetchPresignedRecording(id)` calls a new TanStack server function
(`web/src/server/recordings.ts`) that wraps the existing `getRecording` server
fn and exposes both an `audioUrl` and an `eventsUrl` (today's shape returns
`audioUrl` + `eventsText` inline; we move `eventsText` to a separate R2 object
so both can be presigned and the big audio payload doesn't block the small
events payload). If splitting server-side is more work than wanted in this
phase, keep today's inline `eventsText` and only presign `audioUrl` — API shape
of `getRecording()` from offline doesn't change.

Blob reconstruction on read:
`new Blob([row.audioBytes], { type: mimeFor(row.audioExt) })` +
`URL.createObjectURL(blob)` — call sites that today pass `recording.audioUrl`
into `<audio>` keep working unchanged.

### `src/lesson-bodies.ts`

```ts
// Called by the prefetcher. Fetches every URL in `urls`, packs into
// one row keyed by lessonId+locale, writes IDB. Idempotent — second
// call for the same lessonId overwrites.
export async function ensureLessonCached(
  lessonId: string,
  locale: string,
  urls: {
    bodyChunkUrl: string;
    deferredChunkUrls: readonly string[];
    assetUrls: readonly string[];
  },
  opts?: { onProgress?: (received: number, total: number | null) => void },
): Promise<LessonBodyRow>;

// Called by the SW's fetch handler via the shared db wrapper.
// Returns the URL's cached bytes + mime, or null if this URL isn't
// in any lesson body row.
export async function findByUrl(
  url: string,
): Promise<{ bytes: Uint8Array; mime: string } | null>;

export async function getLessonBody(
  lessonId: string,
  locale: string,
): Promise<LessonBodyRow | null>;
export async function listCachedLessons(): Promise<
  Array<{
    lessonId: string;
    locale: string;
    sizeBytes: number;
    storedAt: number;
  }>
>;
export async function deleteLessonBody(
  lessonId: string,
  locale: string,
): Promise<void>;
export async function totalLessonBytes(): Promise<number>;
```

`findByUrl()` is the SW's entry point. Phase 04 wires the SW's fetch handler to
call this before falling through to the existing `StaleWhileRevalidate` route
for scripts. For efficient lookup from the SW, maintain a secondary index on
each URL referenced by any row: either (a) a separate `url_index` object store
keyed by URL → `(lessonId, locale, "body"|"deferred"|"asset", mime)` that writes
are mirrored into, or (b) an IDB index on the row's union-of-urls (needs
transforming the row shape to make URLs enumerable). Recommend (a): simpler to
reason about, writes stay in one transaction with the row write, no
index-rebuild cost on upgrade.

SW accesses IDB fine (same-origin, service workers have `indexedDB` globally).
`db.ts` detects whether it's running in SW or main-thread context and opens the
same DB either way.

### `src/fetch-through.ts` (internal)

Shared fetch-and-progress helper. Fetches with `cache: 'default'` (lets browser
HTTP cache help), reads via `ReadableStream` with per-chunk progress callbacks,
returns `Uint8Array`. Not exported outside the package.

### `src/index.ts`

```ts
export * as bundles from "./bundles";
export * as recordings from "./recordings";
export * as lessonBodies from "./lesson-bodies";
export type { BundleRow, RecordingRow, LessonBodyRow } from "./schema";
```

Callers import `offline.bundles.get(...)` / `offline.recordings.get(...)` with
explicit table names.

### Package wiring

- `packages/offline/package.json` — `"name": "@week0/offline"`.
  peerDependencies: `@week0/kv` (for `BundleKind`). No other runtime deps.
- Add `"@week0/offline": "workspace:*"` to `web/package.json`,
  `packages/bundling/package.json`.
- `pnpm-workspace.yaml` — `packages/*` already matches; no change.

### Deletes

- `web/src/lib/bundles/cache.ts` — moved to `@week0/offline/bundles`.
- `web/src/lib/bundles/fetch.ts` — merged into `@week0/offline/bundles`.
- `web/src/lib/bundles/index.ts` — becomes a thin re-export of
  `@week0/offline/bundles` that keeps the old `BundlePreopen` shape (bundling's
  `createBrowserProviders` already returns `Preopen`; the intermediate
  `BundlePreopen` type gets inlined).
- `web/src/lib/bundles/manifest.ts` — this file uses `JDK_PIN` etc. which phase
  00 deletes. Already changing — replace with manifest reads from sessionStorage
  per phase 00.

## Verification

- `pnpm --filter @week0/offline typecheck` passes.
- Dev server boots. Open a code lesson. DevTools Application → IDB: `week0`
  database exists, `bundles` store populated, keys like
  `("ristretto", "abc123...")`.
- Reload. Bundle doesn't re-fetch (Network tab shows no `/api/bundles/*`
  request; the IDB path hits first).
- Play a recording (if a lesson has one). DevTools IDB shows `recordings` row
  for the recording id. Reload the lesson; audio plays without a network fetch.
- `offline.bundles.listBundles()` from the DevTools console returns the full
  list.
- Clear site data. Next lesson load re-populates IDB from scratch.
