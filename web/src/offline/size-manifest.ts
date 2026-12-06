import type {
  LessonSizeManifest,
  UnitSizeEntry,
} from "@learnrobotics/metadata/sizes";

export type {
  LessonSizeEntry,
  LessonSizeManifest,
  UnitSizeEntry,
} from "@learnrobotics/metadata/sizes";

const EMPTY: LessonSizeManifest = { units: [], total: 0 };

let cached: Promise<LessonSizeManifest> | null = null;

export function loadSizeManifest(): Promise<LessonSizeManifest> {
  if (typeof fetch === "undefined") return Promise.resolve(EMPTY);
  if (!cached) {
    cached = fetch("/lesson-sizes.json", { credentials: "same-origin" })
      .then((r) => {
        if (r.ok) return r.json() as Promise<LessonSizeManifest>;
        if (r.status === 404 && import.meta.env.DEV) {
          console.warn(
            "[size-manifest] /lesson-sizes.json 404 — expected in dev; the manifest is only emitted by the production build (web/vite-plugins/lesson-size-manifest.ts).",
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
