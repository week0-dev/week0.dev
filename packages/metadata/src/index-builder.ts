// Phase 01 shim: wires the glob-free `registry.ts` with the eager globs
// that the current `@week0/content` consumers rely on. Phase 02 replaces
// this with a `/content/lib/index.ts` that owns the globs and feeds
// `createContentRegistry` directly.
//
// Globs are resolved by Vite against this file's location:
// `packages/metadata/src/index-builder.ts` → three dirs up to reach
// `content/units/...`, `content/starters/...`, etc.

import type { Component } from "solid-js";
import type {
  ChapterDef,
  CompletedProjectDef,
  LessonDef,
  QuizQuestion,
  StarterDef,
  UnitDef,
} from "./types";
import { createContentRegistry as createContentRegistryInner } from "./registry";

export * from "./indexed-types";
export {
  iterLessons,
  findLesson,
  findAdjacentLessons,
  findNextMatchingLesson,
} from "./tree";
export type { LessonLocation } from "./tree";

const unitModules = import.meta.glob<UnitDef>(
  "../../../content/units/*/unit.*.ts",
  { eager: true, import: "default" },
);

const unitBlurbs = import.meta.glob<Component>(
  "../../../content/units/*/blurb.*.mdx",
  { eager: true, import: "default" },
);

const unitPreviews = import.meta.glob<Component>(
  "../../../content/units/*/preview.*.mdx",
  { eager: true, import: "default" },
);
const unitPreviewsTsx = import.meta.glob<Component>(
  "../../../content/units/*/preview.*.tsx",
  { eager: true, import: "default" },
);

const chapterModules = import.meta.glob<ChapterDef>(
  "../../../content/units/*/*/chapter.*.ts",
  { eager: true, import: "default" },
);

const lessonMetas = import.meta.glob<LessonDef>(
  "../../../content/units/*/*/*/meta.*.ts",
  { eager: true, import: "meta" },
);

const lessonBodies = import.meta.glob<Component>(
  "../../../content/units/*/*/*/body.*.mdx",
  { eager: true, import: "default" },
);

const quizQuestions = import.meta.glob<readonly QuizQuestion[]>(
  "../../../content/units/*/*/*/body.*.tsx",
  { eager: true, import: "default" },
);

const starterModules = import.meta.glob<StarterDef>(
  "../../../content/starters/*/*/starter.ts",
  { eager: true, import: "default" },
);
const starterFiles = import.meta.glob<string>(
  "../../../content/starters/*/*/*.{java,md,json,txt}",
  { eager: true, query: "?raw", import: "default" },
);

const completedProjectModules = import.meta.glob<CompletedProjectDef>(
  "../../../content/completed-projects/*/*/project.ts",
  { eager: true, import: "default" },
);
const completedProjectFiles = import.meta.glob<string>(
  "../../../content/completed-projects/*/*/*.{java,md,json,txt}",
  { eager: true, query: "?raw", import: "default" },
);

// Build loader thunks that resolve synchronously by wrapping the eager
// record. Phase 02 replaces these with real lazy loaders built from
// `{ eager: false }` globs.
function eagerLoaders<T>(
  record: Record<string, T>,
): Record<string, () => Promise<T>> {
  const out: Record<string, () => Promise<T>> = {};
  for (const [key, value] of Object.entries(record)) {
    out[key] = () => Promise.resolve(value);
  }
  return out;
}

/**
 * Backwards-compatible registry factory. Phase 01 consumers call this
 * exactly as before (just `{ baseLocale }`); the glob-free inner registry
 * is fed the current eager records plus pre-resolved loader thunks.
 */
export function createContentRegistry(opts: { baseLocale: string }) {
  return createContentRegistryInner({
    baseLocale: opts.baseLocale,
    inputs: {
      unitModules,
      unitBlurbs,
      unitPreviews,
      unitPreviewsTsx,
      chapterModules,
      lessonMetas,
      lessonBodyLoaders: eagerLoaders(lessonBodies),
      quizQuestionsLoaders: eagerLoaders(quizQuestions),
      starterModules,
      starterFileLoaders: eagerLoaders(starterFiles),
      completedProjectModules,
      completedProjectFileLoaders: eagerLoaders(completedProjectFiles),
      lessonBodiesEager: lessonBodies,
      quizQuestionsEager: quizQuestions,
      starterFilesEager: starterFiles,
      completedProjectFilesEager: completedProjectFiles,
    },
  });
}
