// Shape of the lesson-sizes manifest emitted by the Vite plugin at build
// time (dist/client/lesson-sizes.json) and read by the offline modal.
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
