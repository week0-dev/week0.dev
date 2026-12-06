import type { Plugin } from "vite";
import type { OutputBundle, OutputChunk } from "rollup";
import { stripOrderPrefix } from "@learnrobotics/metadata/naming";
import type {
  LessonSizeEntry,
  LessonSizeManifest,
  UnitSizeEntry,
} from "@learnrobotics/metadata/sizes";

// Walks the Rollup output after build, finds the chunk each lesson MDX
// landed in (requires the lazy content glob in packages/content), and
// emits dist/client/lesson-sizes.json. The OfflineModal reads this to
// show per-unit size estimates; status.ts uses the chunk URLs to query
// which lessons are already in the SW runtime cache.
//
// We measure against the `.en.mdx` variant as the canonical baseline —
// per-locale chunk sizes differ slightly but are the same order of
// magnitude, and users only load one locale.

// Lesson bodies live at content/units/<unit>/<chapter>/<lesson>/body.en.mdx.
// Each unit/chapter/lesson segment is `NN-slug`.
const LESSON_PATH_RE =
  /\/content\/units\/(\d+-[^/]+)\/(\d+-[^/]+)\/(\d+-[^/]+)\/body\.en\.mdx$/;

export function lessonSizeManifest(): Plugin {
  return {
    name: "lesson-size-manifest",
    apply: "build",
    generateBundle(_, bundle: OutputBundle) {
      const byUnit = new Map<string, Map<string, LessonSizeEntry>>();
      let total = 0;

      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type !== "chunk") continue;
        const chunk = output as OutputChunk;
        for (const id of chunk.moduleIds) {
          const m = id.match(LESSON_PATH_RE);
          if (!m) continue;
          const unitSlug = stripOrderPrefix(m[1]!);
          const chapterSlug = stripOrderPrefix(m[2]!);
          const lessonSlug = stripOrderPrefix(m[3]!);
          const bytes = Buffer.byteLength(chunk.code, "utf8");
          const unitLessons =
            byUnit.get(unitSlug) ?? new Map<string, LessonSizeEntry>();
          const key = `${chapterSlug}/${lessonSlug}`;
          const existing = unitLessons.get(key);
          if (!existing || existing.bytes < bytes) {
            unitLessons.set(key, { slug: key, bytes, chunk: fileName });
          }
          byUnit.set(unitSlug, unitLessons);
          total += bytes;
          break;
        }
      }

      const units: UnitSizeEntry[] = [...byUnit.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([slug, lessons]) => {
          const list = [...lessons.values()].sort((a, b) =>
            a.slug.localeCompare(b.slug),
          );
          return {
            slug,
            total: list.reduce((n, l) => n + l.bytes, 0),
            lessons: list,
          };
        });

      const manifest: LessonSizeManifest = { units, total };
      this.emitFile({
        type: "asset",
        fileName: "lesson-sizes.json",
        source: JSON.stringify(manifest, null, 2),
      });
    },
  };
}
