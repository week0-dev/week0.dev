// Barrel re-export. Callers can either:
//   - Import the namespace: `import * as offline from "@week0/offline"`
//     and call `offline.bundles.getBundle(...)` / `offline.recordings.getRecording(...)`.
//   - Import a single table: `import * as bundles from "@week0/offline/bundles"`.
//
// Per-table subpath imports keep dead-code elimination tight for
// consumers that only use one table (e.g. the SW only needs
// lesson-bodies + bundles).

export * as bundles from "./bundles";
export * as recordings from "./recordings";
export * as lessonBodies from "./lesson-bodies";
export * as urlIndex from "./url-index";
export * as prefetch from "./prefetch";

export type {
  BundleRow,
  RecordingRow,
  LessonBodyRow,
  UrlIndexRow,
} from "./schema";
