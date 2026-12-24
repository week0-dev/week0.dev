// Typed IndexedDB schema for `@week0/offline`. One `week0` database,
// four object stores. Treat these like SQL tables - table name + column
// types + primary key, versioned via DB_VERSION. Bump DB_VERSION and
// add an onupgradeneeded branch in db.ts when the schema changes.

import type { BundleKind } from "@week0/kv/keys";

export const DB_NAME = "week0";
export const DB_VERSION = 1;

const TABLES = ["bundles", "recordings", "lesson_bodies", "url_index"] as const;
export type TableName = (typeof TABLES)[number];

// Primary keys per table - exported so the Tx<K> helper can constrain
// `get` / `delete` signatures. `bundles` keys on the (kind, sha, file)
// tuple; `lesson_bodies` on the (lessonId, locale) tuple via keyPath
// composite - see db.ts onupgradeneeded.

type BundlePrimaryKey = [BundleKind, string, string];
type RecordingPrimaryKey = string;
type LessonBodyPrimaryKey = [string, string];
type UrlIndexPrimaryKey = string;

export type BundleRow = {
  kind: BundleKind;
  sha: string;
  file: string;
  bytes: Uint8Array;
  mime: string;
  storedAt: number;
  sizeBytes: number;
};

export type RecordingRow = {
  // sha256 hex of the upload - see @week0/db recording schema.
  id: string;
  // Rows cached before recordings became m4a-only hold another value here.
  audioExt: "m4a";
  audioBytes: Uint8Array;
  // JSONL event stream, inline as text (small vs. the audio payload).
  eventsText: string;
  // Optional metadata.json text - present for post-migration recordings.
  metadataText: string | null;
  storedAt: number;
  sizeBytes: number;
};

export type LessonBodyRow = {
  // Composite primary key via keyPath ['lessonId', 'locale'].
  lessonId: string;
  locale: string;
  // The main body chunk's URL + bytes.
  bodyChunkUrl: string;
  bodyChunkBytes: Uint8Array;
  // Every deferred chunk the body split out via <Defer> + lazy()
  // (three.js scenes, canvas sims, etc). Keyed by chunk URL → bytes.
  deferredChunks: Record<string, Uint8Array>;
  // Any lesson-referenced binary assets fetched eagerly on download
  // (images, mp3 snippets, etc). Keyed by URL → bytes + mime.
  assets: Record<string, { bytes: Uint8Array; mime: string }>;
  storedAt: number;
  // Sum of body + deferred + assets. Duplicate of what we could compute
  // on the fly, but kept so listCachedLessons() is a plain table scan.
  sizeBytes: number;
};

// Secondary store populated alongside every lesson_bodies write. Lets
// the SW fetch handler do a point-lookup by URL without scanning
// every lesson row. Rebuilt from lesson_bodies on upgrade if needed.
export type UrlIndexRow = {
  url: string;
  lessonId: string;
  locale: string;
  category: "body" | "deferred" | "asset";
  mime: string;
};

// Map table name → its row shape + primary-key shape. Used by the Tx<K>
// helper in db.ts to type-narrow per table.
type TableSchema = {
  bundles: { row: BundleRow; key: BundlePrimaryKey };
  recordings: { row: RecordingRow; key: RecordingPrimaryKey };
  lesson_bodies: { row: LessonBodyRow; key: LessonBodyPrimaryKey };
  url_index: { row: UrlIndexRow; key: UrlIndexPrimaryKey };
};

export type RowOf<K extends TableName> = TableSchema[K]["row"];
export type KeyOf<K extends TableName> = TableSchema[K]["key"];
