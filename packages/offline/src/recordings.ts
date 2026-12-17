// Table: recordings - audio bytes + JSONL events per recording id.
//
// Single safe entrypoint: `getRecording(id)` returns the reconstructed
// Recording object regardless of whether it came from IDB or a fresh
// presigned R2 fetch. Blob URL is created inline on read so call sites
// that pass `recording.audioUrl` into `<audio>` keep working unchanged.
//
// Server-fn plumbing: `@week0/offline` can't import TanStack Start's
// createServerFn without pulling it into a leaf package - instead the
// caller registers a fetcher via `setRecordingFetcher()` at app boot.
// The caller owns the server-fn wiring.

import { withDb } from "./db";
import type { RecordingRow } from "./schema";

export type Recording = {
  id: string;
  audioBlob: Blob;
  // Session-stable blob URL (createObjectURL). The caller is
  // responsible for revoking when it's done with the recording; we
  // don't track consumers here.
  audioUrl: string;
  eventsText: string;
  metadataText: string | null;
};

// Shape the app-side server fn is adapted into. Keeps the inline
// `eventsText` form (per phase 03 spec's simpler alternative) - only
// the big audio payload is presigned.
export type PresignedRecording = {
  audioUrl: string;
  audioExt: "webm" | "mp4" | "ogg";
  eventsText: string;
  metadataText: string | null;
};

export type RecordingFetcher = (id: string) => Promise<PresignedRecording>;

let fetcher: RecordingFetcher | null = null;

// Called once at app boot to register the server fn adapter. If
// `getRecording()` is called before this fires, callers get a thrown
// error with a hint. Separate from `getRecording` so main-thread and
// SW contexts can inject their own transport.
export function setRecordingFetcher(f: RecordingFetcher): void {
  fetcher = f;
}

function mimeFor(ext: RecordingRow["audioExt"]): string {
  switch (ext) {
    case "webm":
      return "audio/webm";
    case "mp4":
      return "audio/mp4";
    case "ogg":
      return "audio/ogg";
  }
}

function toRecording(row: RecordingRow): Recording {
  // Slice to a fresh ArrayBuffer because lib.dom.d.ts's Blob ctor
  // insists on `ArrayBufferView<ArrayBuffer>` (not SharedArrayBuffer).
  // Typed-array `buffer` is `ArrayBufferLike`, which is wider - so we
  // copy the view's byte range into a known-ArrayBuffer slice.
  const buf = row.audioBytes.slice().buffer;
  const audioBlob = new Blob([buf], { type: mimeFor(row.audioExt) });
  return {
    id: row.id,
    audioBlob,
    audioUrl: URL.createObjectURL(audioBlob),
    eventsText: row.eventsText,
    metadataText: row.metadataText,
  };
}

async function readFromDb(id: string): Promise<RecordingRow | null> {
  if (typeof indexedDB === "undefined") return null;
  return withDb((txFor) => txFor("recordings", "readonly").get(id));
}

async function writeToDb(row: RecordingRow): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await withDb((txFor) => txFor("recordings", "readwrite").put(row));
}

export async function getRecording(id: string): Promise<Recording> {
  const cached = await readFromDb(id);
  if (cached) return toRecording(cached);

  if (!fetcher) {
    throw new Error(
      "@week0/offline: no RecordingFetcher registered. Call setRecordingFetcher(...) at app boot before invoking getRecording().",
    );
  }
  const presigned = await fetcher(id);
  const audioResp = await fetch(presigned.audioUrl);
  if (!audioResp.ok) {
    throw new Error(
      `recording audio fetch failed: ${audioResp.status} for ${id}`,
    );
  }
  const audioBytes = new Uint8Array(await audioResp.arrayBuffer());
  const row: RecordingRow = {
    id,
    audioExt: presigned.audioExt,
    audioBytes,
    eventsText: presigned.eventsText,
    metadataText: presigned.metadataText,
    storedAt: Date.now(),
    sizeBytes: audioBytes.byteLength + presigned.eventsText.length,
  };
  try {
    await writeToDb(row);
  } catch (err) {
    if (typeof console !== "undefined") {
      console.warn("[@week0/offline] recording write failed", err);
    }
  }
  return toRecording(row);
}

export async function listRecordings(): Promise<
  Array<{ id: string; sizeBytes: number; storedAt: number }>
> {
  if (typeof indexedDB === "undefined") return [];
  const rows = await withDb((txFor) => txFor("recordings", "readonly").list());
  return rows.map((r) => ({
    id: r.id,
    sizeBytes: r.sizeBytes,
    storedAt: r.storedAt,
  }));
}

export async function deleteRecording(id: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await withDb((txFor) => txFor("recordings", "readwrite").delete(id));
}

export async function totalRecordingBytes(): Promise<number> {
  if (typeof indexedDB === "undefined") return 0;
  const rows = await withDb((txFor) => txFor("recordings", "readonly").list());
  return rows.reduce((sum, r) => sum + r.sizeBytes, 0);
}
