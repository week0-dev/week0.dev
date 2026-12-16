// Legacy "sizes" shape — kept as a transition type for the OfflineModal
// which still consumes it through `web/src/offline/size-manifest.ts`. The
// current (Wave 4) Vite plugin emits a richer per-chapter manifest at
// `dist/client/lesson-manifest.json`; that adapter flattens it back to
// `LessonSizeManifest` for one more wave while Wave 7 rewrites the modal
// to consume the new shape (and the `content.lessonAssets()` namespace
// helper) directly.
//
// Types only — no runtime; `loadSizeManifest()` lives in web/ because it
// does a browser `fetch`.

export type LessonSizeEntry = {
  slug: string;
  bytes: number;
  chunk: string;
};

export type UnitSizeEntry = {
  slug: string;
  total: number;
  lessons: LessonSizeEntry[];
};

export type LessonSizeManifest = {
  units: UnitSizeEntry[];
  total: number;
};
