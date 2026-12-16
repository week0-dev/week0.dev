import type { LessonSizeManifest, UnitSizeEntry } from "@week0/metadata/sizes";

export type {
  LessonSizeEntry,
  LessonSizeManifest,
  UnitSizeEntry,
} from "@week0/metadata/sizes";

// The Wave 4 Vite plugin emits a per-unit / per-chapter / per-lesson
// manifest at `/lesson-manifest.json` (see
// `web/vite-plugins/lesson-manifest.ts`). Until Wave 7 rewrites the
// OfflineModal to consume the richer shape directly, we flatten it into
// the legacy `LessonSizeManifest` the modal expects — `chapterSlug/lessonSlug`
// keys with a single aggregated byte count per lesson and the first chunk
// as the representative URL.

type ManifestLesson = {
  slug: string;
  bytes: number;
  chunks: string[];
};

type ManifestChapter = {
  slug: string;
  total: number;
  lessons: ManifestLesson[];
};

type ManifestUnit = {
  slug: string;
  total: number;
  chapters: ManifestChapter[];
};

type RawManifest = {
  version?: 1;
  units: ManifestUnit[];
  total: number;
};

const EMPTY: LessonSizeManifest = { units: [], total: 0 };

let cached: Promise<LessonSizeManifest> | null = null;

function flatten(raw: RawManifest): LessonSizeManifest {
  const units: UnitSizeEntry[] = raw.units.map((unit) => ({
    slug: unit.slug,
    total: unit.total,
    lessons: unit.chapters.flatMap((chapter) =>
      chapter.lessons.map((lesson) => ({
        slug: `${chapter.slug}/${lesson.slug}`,
        bytes: lesson.bytes,
        chunk: lesson.chunks[0] ?? "",
      })),
    ),
  }));
  return { units, total: raw.total };
}

export function loadSizeManifest(): Promise<LessonSizeManifest> {
  if (typeof fetch === "undefined") return Promise.resolve(EMPTY);
  if (!cached) {
    cached = fetch("/lesson-manifest.json", { credentials: "same-origin" })
      .then((r) => {
        if (r.ok)
          return (r.json() as Promise<RawManifest>).then((raw) => flatten(raw));
        if (r.status === 404 && import.meta.env.DEV) {
          console.warn(
            "[size-manifest] /lesson-manifest.json 404 — expected in dev; the manifest is only emitted by the production build (web/vite-plugins/lesson-manifest.ts).",
          );
        }
        return EMPTY;
      })
      .catch(() => EMPTY);
  }
  return cached;
}

export function findUnitSize(
  m: LessonSizeManifest | undefined,
  unitSlug: string,
): UnitSizeEntry | undefined {
  return m?.units.find((u) => u.slug === unitSlug);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
