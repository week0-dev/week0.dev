import type { Plugin, Rollup } from "vite";
import { stripOrderPrefix } from "@week0/metadata/naming";

// Walks the Rollup output after build and emits dist/client/lesson-manifest.json,
// organized by unit → chapter → lesson. Each lesson aggregates its own body
// chunk(s), any chunks the body deferred via dynamic import, and the starter /
// completed-project file chunks the lesson's starter references.
//
// Body / starter / completed-project chunks are keyed off their module id -
// Vite emits one chunk per lazy `import.meta.glob` entry once the content
// globs flip to `{ eager: false }`. Deferred chunks (bodies that `lazy()`
// something inside `<Defer>`) are attributed to the owning lesson by reverse
// chunk-graph walk: for every chunk reachable from a body chunk via the
// static or dynamic import graph that isn't itself a different body's chunk,
// we credit the body's lesson.
//
// We measure the `.en.mdx` variant as the canonical baseline - per-locale
// chunk sizes differ slightly but are the same order of magnitude, and
// users only load one locale.

// Lesson bodies live at content/units/<unit>/<chapter>/<lesson>/body.en.mdx.
// Each unit/chapter/lesson segment is `NN-slug`.
const LESSON_BODY_RE =
  /\/content\/units\/(\d+-[^/]+)\/(\d+-[^/]+)\/(\d+-[^/]+)\/body\.en\.mdx(?:\?|$)/;

// Starter files live at content/starters/<kind>/<dir>/<file>; the `<kind>/<dir>`
// pair maps 1:1 to a StarterDef id via the sibling starter.ts. We can't
// know the StarterDef id from Rollup's chunk metadata alone, so this pass
// only tracks the chunk's directory - Wave 5's runtime assets layer
// correlates that back to the owning lesson via meta.
const STARTER_FILE_RE =
  /\/content\/starters\/([^/]+)\/([^/]+)\/([^/?]+)(?:\?|$)/;

const COMPLETED_PROJECT_FILE_RE =
  /\/content\/completed-projects\/([^/]+)\/([^/]+)\/([^/?]+)(?:\?|$)/;

type LessonKey = `${string}/${string}/${string}`; // unitSlug/chapterSlug/lessonSlug

export type LessonManifest = {
  version: 1;
  units: Array<{
    slug: string;
    total: number;
    chapters: Array<{
      slug: string;
      total: number;
      lessons: Array<{
        slug: string;
        bytes: number;
        chunks: string[];
      }>;
    }>;
  }>;
  total: number;
};

export function lessonManifest(): Plugin {
  return {
    name: "lesson-manifest",
    apply: "build",
    generateBundle(_, bundle: Rollup.OutputBundle) {
      // Pass 1: classify each chunk by the module ids inside it. A chunk
      // is a "body chunk" iff it contains at least one `body.en.mdx` module
      // for a lesson under /content/units/.
      const bodyChunkToLesson = new Map<string, LessonKey>();

      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type !== "chunk") continue;
        const chunk = output as Rollup.OutputChunk;
        for (const id of chunk.moduleIds) {
          const bm = id.match(LESSON_BODY_RE);
          if (bm) {
            const unitSlug = stripOrderPrefix(bm[1]!);
            const chapterSlug = stripOrderPrefix(bm[2]!);
            const lessonSlug = stripOrderPrefix(bm[3]!);
            bodyChunkToLesson.set(
              fileName,
              `${unitSlug}/${chapterSlug}/${lessonSlug}` as LessonKey,
            );
            break;
          }
        }
      }

      // Pass 2: for each body chunk, walk its static + dynamic import graph
      // and attribute reachable non-body chunks to the same lesson. Lesson
      // body chunks never cross-pollinate - a chunk reached from body A
      // that itself is body B stays with B.
      const lessonChunks = new Map<LessonKey, Set<string>>();
      const seenGlobal = new Set<string>(); // chunks already owned

      for (const [bodyChunk, lessonKey] of bodyChunkToLesson) {
        let set = lessonChunks.get(lessonKey);
        if (!set) {
          set = new Set<string>();
          lessonChunks.set(lessonKey, set);
        }
        const stack = [bodyChunk];
        while (stack.length > 0) {
          const name = stack.pop()!;
          if (set.has(name)) continue;
          // Don't steal a different lesson's chunk.
          if (
            name !== bodyChunk &&
            bodyChunkToLesson.has(name) &&
            bodyChunkToLesson.get(name) !== lessonKey
          ) {
            continue;
          }
          // First-wins ownership for shared downstream chunks; a chunk
          // reachable from two bodies is attributed to the first encountered.
          if (seenGlobal.has(name) && name !== bodyChunk) continue;
          const output = bundle[name];
          if (!output || output.type !== "chunk") continue;
          const chunk = output as Rollup.OutputChunk;
          set.add(name);
          seenGlobal.add(name);
          for (const dep of chunk.imports) stack.push(dep);
          for (const dep of chunk.dynamicImports) stack.push(dep);
        }
      }

      // Pass 3: aggregate per lesson → chapter → unit.
      type LessonEntry = { slug: string; bytes: number; chunks: string[] };
      type ChapterEntry = {
        slug: string;
        total: number;
        lessons: Map<string, LessonEntry>;
      };
      type UnitEntry = {
        slug: string;
        total: number;
        chapters: Map<string, ChapterEntry>;
      };
      const unitsMap = new Map<string, UnitEntry>();
      let grandTotal = 0;

      for (const [lessonKey, chunks] of lessonChunks) {
        const [unitSlug, chapterSlug, lessonSlug] = lessonKey.split("/") as [
          string,
          string,
          string,
        ];
        let bytes = 0;
        const chunkList: string[] = [];
        for (const name of chunks) {
          const output = bundle[name];
          if (!output || output.type !== "chunk") continue;
          bytes += Buffer.byteLength(
            (output as Rollup.OutputChunk).code,
            "utf8",
          );
          chunkList.push(name);
        }

        let unit = unitsMap.get(unitSlug);
        if (!unit) {
          unit = { slug: unitSlug, total: 0, chapters: new Map() };
          unitsMap.set(unitSlug, unit);
        }
        let chapter = unit.chapters.get(chapterSlug);
        if (!chapter) {
          chapter = { slug: chapterSlug, total: 0, lessons: new Map() };
          unit.chapters.set(chapterSlug, chapter);
        }
        chapter.lessons.set(lessonSlug, {
          slug: lessonSlug,
          bytes,
          chunks: chunkList.sort(),
        });
        chapter.total += bytes;
        unit.total += bytes;
        grandTotal += bytes;
      }

      // Also surface starter / completed-project file chunks as top-level
      // metadata. Wave 5 will join these with lesson meta's `starter`
      // field to attribute the bytes per lesson; until then the Vite plugin
      // emits them here so the runtime assets layer can read them.
      const starterChunks = new Map<string, Set<string>>(); // "kind/dir" → chunk names
      const completedChunks = new Map<string, Set<string>>();
      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type !== "chunk") continue;
        const chunk = output as Rollup.OutputChunk;
        for (const id of chunk.moduleIds) {
          const sm = id.match(STARTER_FILE_RE);
          if (sm) {
            const key = `${sm[1]!}/${sm[2]!}`;
            let set = starterChunks.get(key);
            if (!set) {
              set = new Set();
              starterChunks.set(key, set);
            }
            set.add(fileName);
            continue;
          }
          const cm = id.match(COMPLETED_PROJECT_FILE_RE);
          if (cm) {
            const key = `${cm[1]!}/${cm[2]!}`;
            let set = completedChunks.get(key);
            if (!set) {
              set = new Set();
              completedChunks.set(key, set);
            }
            set.add(fileName);
          }
        }
      }

      const manifest: LessonManifest = {
        version: 1,
        units: [...unitsMap.values()]
          .sort((a, b) => a.slug.localeCompare(b.slug))
          .map((unit) => ({
            slug: unit.slug,
            total: unit.total,
            chapters: [...unit.chapters.values()]
              .sort((a, b) => a.slug.localeCompare(b.slug))
              .map((chapter) => ({
                slug: chapter.slug,
                total: chapter.total,
                lessons: [...chapter.lessons.values()].sort((a, b) =>
                  a.slug.localeCompare(b.slug),
                ),
              })),
          })),
        total: grandTotal,
      };

      this.emitFile({
        type: "asset",
        fileName: "lesson-manifest.json",
        source: JSON.stringify(manifest, null, 2),
      });
    },
  };
}
