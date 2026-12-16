import type { Component } from "solid-js";
import { parseSegment } from "./naming.mjs";
import {
  findLesson,
  findAdjacentLessons,
  findNextMatchingLesson,
  iterLessons,
} from "./tree";
import type {
  ChapterDef,
  CompletedProjectDef,
  LessonDef,
  QuizLessonDef,
  QuizQuestion,
  StarterDef,
  UnitDef,
  UnitSectionDef,
} from "./types";
import type {
  ContentIndex,
  IndexedChapter,
  IndexedCompletedProject,
  IndexedStarter,
  IndexedUnit,
} from "./indexed-types";

export { iterLessons, findLesson, findAdjacentLessons, findNextMatchingLesson };
export type { LessonLocation } from "./tree";

type NonQuizLessonDef = Exclude<LessonDef, QuizLessonDef>;

/**
 * Glob-free inputs for the content registry. The caller (`content/lib/index.ts`
 * in phase 02) owns the `import.meta.glob` calls and hands the registry the
 * eager metadata records plus loader thunks for the deferred content.
 *
 * Metadata is kept eager because the per-locale index needs to resolve
 * every unit / chapter / lesson at build time to compute aggregates and
 * ordering. Bodies / quiz questions / starter files / completed-project
 * files are lazy (loader thunks) because they're the bulky per-lesson
 * chunks the SSR / IDB route layer wants to hand off as discrete bytes.
 *
 * Phase 01 note: `lessonBodies` / `quizQuestions` / `starterFiles` /
 * `completedProjectFiles` eager records are still accepted for backwards
 * compatibility with the current `IndexedLesson.Body` surface. Phase 02
 * drops those alongside the fields on the indexed types.
 */
export type RegistryInputs = {
  // Per-locale unit metadata: path → unit.<locale>.ts default export.
  unitModules: Record<string, UnitDef>;
  // Per-locale unit blurb MDX: path → default export.
  unitBlurbs: Record<string, Component>;
  // Per-locale unit preview MDX: path → default export.
  unitPreviews: Record<string, Component>;
  // Per-locale unit preview TSX: path → default export. Overrides MDX
  // when both exist for a given locale.
  unitPreviewsTsx: Record<string, Component>;
  // Per-locale chapter metadata: path → chapter.<locale>.ts default export.
  chapterModules: Record<string, ChapterDef>;
  // Per-locale lesson metadata: path → meta.<locale>.ts `meta` named export.
  lessonMetas: Record<string, LessonDef>;
  // Per-locale lesson body loaders (reading / code / sim / etc.): path →
  // thunk producing the MDX default-exported Solid Component.
  lessonBodyLoaders: Record<string, () => Promise<Component>>;
  // Per-locale quiz question loaders: path → thunk producing the question array.
  quizQuestionsLoaders: Record<string, () => Promise<readonly QuizQuestion[]>>;
  // Starter metadata: path → starter.ts default export.
  starterModules: Record<string, StarterDef>;
  // Starter file loaders: path → thunk producing the raw file text.
  starterFileLoaders: Record<string, () => Promise<string>>;
  // Completed project metadata: path → project.ts default export.
  completedProjectModules: Record<string, CompletedProjectDef>;
  // Completed project file loaders: path → thunk producing the raw file text.
  completedProjectFileLoaders: Record<string, () => Promise<string>>;
  /** Phase 01 compat: eager body records so `getContentIndex` can fill
   * `IndexedLesson.Body` synchronously. Phase 02 drops this field once
   * consumers have migrated to `loadLessonBody()`. */
  lessonBodiesEager?: Record<string, Component>;
  /** Phase 01 compat: eager quiz question records. */
  quizQuestionsEager?: Record<string, readonly QuizQuestion[]>;
  /** Phase 01 compat: eager starter file records (raw text). */
  starterFilesEager?: Record<string, string>;
  /** Phase 01 compat: eager completed-project file records (raw text). */
  completedProjectFilesEager?: Record<string, string>;
};

function parseLocaleFile(
  name: string,
  prefix: "unit" | "chapter" | "meta" | "body" | "preview" | "blurb",
): { locale: string; ext: "ts" | "mdx" | "tsx" } {
  const m = name.match(new RegExp(`^${prefix}\\.([a-z-]+)\\.(ts|mdx|tsx)$`));
  if (!m)
    throw new Error(
      `content: expected ${prefix}.<locale>.<ext>, got "${name}"`,
    );
  return { locale: m[1]!, ext: m[2]! as "ts" | "mdx" | "tsx" };
}

function segments(path: string): string[] {
  const marker = "/units/";
  const i = path.indexOf(marker);
  if (i === -1) throw new Error(`content: path missing /units/: ${path}`);
  return path.slice(i + marker.length).split("/");
}

type UnitBucket = {
  dir: string;
  byLocale: Map<string, UnitDef>;
  blurbsByLocale: Map<string, Component>;
  previewsByLocale: Map<string, Component>;
};
type ChapterBucket = {
  dir: string;
  unitDir: string;
  byLocale: Map<string, ChapterDef>;
};
type LessonLocaleEntry =
  | { meta: NonQuizLessonDef; Body: Component }
  | { meta: QuizLessonDef; questions: readonly QuizQuestion[] };
type LessonBucket = {
  unitDir: string;
  chapterDir: string;
  lessonDir: string;
  order: number;
  slug: string;
  byLocale: Map<string, LessonLocaleEntry>;
};

function collectBuckets(inputs: RegistryInputs): {
  units: Map<string, UnitBucket>;
  chapters: Map<string, ChapterBucket>;
  lessons: Map<string, LessonBucket>;
} {
  const units = new Map<string, UnitBucket>();
  const chapters = new Map<string, ChapterBucket>();
  const lessons = new Map<string, LessonBucket>();

  const unitBucket = (dir: string): UnitBucket => {
    let b = units.get(dir);
    if (!b) {
      b = {
        dir,
        byLocale: new Map(),
        blurbsByLocale: new Map<string, Component>(),
        previewsByLocale: new Map<string, Component>(),
      };
      units.set(dir, b);
    }
    return b;
  };

  for (const [path, def] of Object.entries(inputs.unitModules)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[1]!, "unit");
    unitBucket(parts[0]!).byLocale.set(locale, def);
  }

  for (const [path, Blurb] of Object.entries(inputs.unitBlurbs)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[1]!, "blurb");
    unitBucket(parts[0]!).blurbsByLocale.set(locale, Blurb);
  }

  for (const [path, Preview] of Object.entries(inputs.unitPreviews)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[1]!, "preview");
    unitBucket(parts[0]!).previewsByLocale.set(locale, Preview);
  }
  for (const [path, Preview] of Object.entries(inputs.unitPreviewsTsx)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[1]!, "preview");
    unitBucket(parts[0]!).previewsByLocale.set(locale, Preview);
  }

  for (const [path, def] of Object.entries(inputs.chapterModules)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[2]!, "chapter");
    const key = `${parts[0]}/${parts[1]}`;
    const b = chapters.get(key) ?? {
      dir: parts[1]!,
      unitDir: parts[0]!,
      byLocale: new Map(),
    };
    b.byLocale.set(locale, def);
    chapters.set(key, b);
  }

  const bodyLookup = new Map<string, Component>();
  for (const [path, Body] of Object.entries(inputs.lessonBodiesEager ?? {})) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[3]!, "body");
    bodyLookup.set(`${parts[0]}/${parts[1]}/${parts[2]}/${locale}`, Body);
  }
  const questionsLookup = new Map<string, readonly QuizQuestion[]>();
  for (const [path, qs] of Object.entries(inputs.quizQuestionsEager ?? {})) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[3]!, "body");
    questionsLookup.set(`${parts[0]}/${parts[1]}/${parts[2]}/${locale}`, qs);
  }

  for (const [path, def] of Object.entries(inputs.lessonMetas)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[3]!, "meta");
    const { order, slug } = parseSegment(parts[2]!);
    const key = `${parts[0]}/${parts[1]}/${slug}`;
    const b = lessons.get(key) ?? {
      unitDir: parts[0]!,
      chapterDir: parts[1]!,
      lessonDir: parts[2]!,
      order,
      slug,
      byLocale: new Map<string, LessonLocaleEntry>(),
    };
    const lookupKey = `${parts[0]}/${parts[1]}/${parts[2]}/${locale}`;
    if (def.kind === "quiz") {
      const questions = questionsLookup.get(lookupKey);
      if (!questions) {
        throw new Error(
          `content: quiz meta at ${path} has no sibling body.${locale}.tsx`,
        );
      }
      b.byLocale.set(locale, { meta: def, questions });
    } else {
      const Body = bodyLookup.get(lookupKey);
      if (!Body) {
        throw new Error(
          `content: lesson meta at ${path} has no sibling body.${locale}.mdx`,
        );
      }
      b.byLocale.set(locale, { meta: def as NonQuizLessonDef, Body });
    }
    lessons.set(key, b);
  }

  return { units, chapters, lessons };
}

function pick<T>(
  byLocale: Map<string, T>,
  locale: string,
  baseLocale: string,
): T {
  return byLocale.get(locale) ?? byLocale.get(baseLocale)!;
}

function buildIndex(
  locale: string,
  baseLocale: string,
  inputs: RegistryInputs,
  buckets: ReturnType<typeof collectBuckets>,
): ContentIndex {
  const unitsByDir = new Map<string, IndexedUnit>();

  for (const b of buckets.units.values()) {
    const def = pick(b.byLocale, locale, baseLocale);
    const { order, slug } = parseSegment(b.dir);
    const Blurb =
      b.blurbsByLocale.get(locale) ?? b.blurbsByLocale.get(baseLocale);
    if (!Blurb) {
      throw new Error(
        `content: unit "${b.dir}" has no blurb.${locale}.mdx (or blurb.${baseLocale}.mdx fallback)`,
      );
    }
    const Preview =
      b.previewsByLocale.get(locale) ?? b.previewsByLocale.get(baseLocale);
    const locales = [...b.byLocale.keys()].filter((l) =>
      b.blurbsByLocale.has(l),
    );
    const { sections: declaredSections, ...rest } = def;
    unitsByDir.set(b.dir, {
      ...rest,
      order,
      slug,
      locales,
      chapters: [],
      Blurb,
      Preview,
      sections: declaredSections ?? [],
      totals: { lessonCount: 0, estMinutes: undefined },
    });
  }

  const chaptersByKey = new Map<string, IndexedChapter>();
  for (const b of buckets.chapters.values()) {
    const def = pick(b.byLocale, locale, baseLocale);
    const { order, slug } = parseSegment(b.dir);
    const chapter: IndexedChapter = { ...def, order, slug, lessons: [] };
    const unit = unitsByDir.get(b.unitDir)!;
    unit.chapters.push(chapter);
    chaptersByKey.set(`${b.unitDir}/${b.dir}`, chapter);
  }

  for (const b of buckets.lessons.values()) {
    const entry = pick(b.byLocale, locale, baseLocale);
    const chapter = chaptersByKey.get(`${b.unitDir}/${b.chapterDir}`)!;
    const base = {
      order: b.order,
      slug: b.slug,
      locales: [...b.byLocale.keys()] as readonly string[],
    };
    if (entry.meta.kind === "quiz") {
      chapter.lessons.push({
        ...entry.meta,
        ...base,
        questions: (entry as { questions: readonly QuizQuestion[] }).questions,
      });
    } else {
      chapter.lessons.push({
        ...entry.meta,
        ...base,
        Body: (entry as { Body: Component }).Body,
      });
    }
  }

  const starters: Record<string, IndexedStarter> = {};
  const contentsByDir = new Map<string, Record<string, string>>();
  for (const [path, content] of Object.entries(
    inputs.starterFilesEager ?? {},
  )) {
    const m = path.match(/\/starters\/[^/]+\/([^/]+)\/([^/]+)$/);
    if (!m) continue;
    const [, dirName, fileName] = m;
    const map = contentsByDir.get(dirName!) ?? {};
    map[fileName!] = content;
    contentsByDir.set(dirName!, map);
  }
  for (const [path, def] of Object.entries(inputs.starterModules)) {
    const m = path.match(/\/starters\/[^/]+\/([^/]+)\/starter\.ts$/);
    const dirName = m?.[1] ?? def.id;
    starters[def.id] = {
      ...def,
      contents: contentsByDir.get(dirName) ?? {},
    };
  }

  const completedProjects: Record<string, IndexedCompletedProject> = {};
  const completedContentsByDir = new Map<string, Record<string, string>>();
  for (const [path, content] of Object.entries(
    inputs.completedProjectFilesEager ?? {},
  )) {
    const m = path.match(/\/completed-projects\/([^/]+\/[^/]+)\/([^/]+)$/);
    if (!m) continue;
    const [, dirName, fileName] = m;
    const map = completedContentsByDir.get(dirName!) ?? {};
    map[fileName!] = content;
    completedContentsByDir.set(dirName!, map);
  }
  for (const [path, def] of Object.entries(inputs.completedProjectModules)) {
    const m = path.match(/\/completed-projects\/([^/]+\/[^/]+)\/project\.ts$/);
    const dirName = m?.[1] ?? def.id;
    completedProjects[def.id] = {
      ...def,
      contents: completedContentsByDir.get(dirName) ?? {},
    };
  }

  const units = [...unitsByDir.values()].sort((a, b) => a.order - b.order);
  for (const u of units) {
    u.chapters.sort((a, b) => a.order - b.order);
    for (const c of u.chapters) c.lessons.sort((a, b) => a.order - b.order);
    const allLessons = u.chapters.flatMap((c) => c.lessons);
    const withEstimate = allLessons.filter(
      (l): l is typeof l & { estMinutes: number } =>
        typeof l.estMinutes === "number",
    );
    u.totals = {
      lessonCount: allLessons.length,
      estMinutes:
        withEstimate.length === 0
          ? undefined
          : withEstimate.reduce((sum, l) => sum + l.estMinutes, 0),
    };
    if (u.sections.length > 0) {
      const chapterSlugs = new Set(u.chapters.map((c) => c.slug));
      const valid: UnitSectionDef[] = [];
      for (const s of u.sections) {
        if (chapterSlugs.has(s.beforeChapter)) valid.push(s);
        else
          console.warn(
            `content: unit "${u.slug}" has section "${s.title}" anchored to "${s.beforeChapter}", which is not a chapter slug in this unit — section dropped`,
          );
      }
      u.sections = valid;
    }
  }

  return { units, starters, completedProjects };
}

function findLoaderKey(
  loaders: Record<string, unknown>,
  suffix: string,
): string | undefined {
  for (const key of Object.keys(loaders)) {
    if (key.endsWith(suffix)) return key;
  }
  return undefined;
}

/**
 * Build a content registry from eager metadata + loader thunks. The caller
 * owns the glob resolution; this module only knows how to join the pieces.
 *
 * `getContentIndex(locale)` is memoized per locale. The async `load*`
 * helpers always hit the loader records — phase 04 replaces those thunks
 * with IDB-aware ones.
 */
export function createContentRegistry(opts: {
  baseLocale: string;
  inputs: RegistryInputs;
}) {
  const buckets = collectBuckets(opts.inputs);
  const indexCache = new Map<string, ContentIndex>();

  function getContentIndex(locale: string): ContentIndex {
    let cached = indexCache.get(locale);
    if (!cached) {
      cached = buildIndex(locale, opts.baseLocale, opts.inputs, buckets);
      indexCache.set(locale, cached);
    }
    return cached;
  }

  async function loadLessonBody(
    _unitSlug: string,
    _chapterSlug: string,
    lessonSlug: string,
    locale: string,
  ): Promise<Component> {
    const suffix = `/${lessonSlug}/body.${locale}.mdx`;
    const key = findLoaderKey(opts.inputs.lessonBodyLoaders, suffix);
    if (!key) {
      const fallback = `/${lessonSlug}/body.${opts.baseLocale}.mdx`;
      const fallbackKey = findLoaderKey(
        opts.inputs.lessonBodyLoaders,
        fallback,
      );
      if (!fallbackKey) {
        throw new Error(
          `content: no body loader for lesson "${lessonSlug}" in ${locale} or ${opts.baseLocale}`,
        );
      }
      return opts.inputs.lessonBodyLoaders[fallbackKey]!();
    }
    return opts.inputs.lessonBodyLoaders[key]!();
  }

  async function loadQuizQuestions(
    _unitSlug: string,
    _chapterSlug: string,
    lessonSlug: string,
    locale: string,
  ): Promise<readonly QuizQuestion[]> {
    const suffix = `/${lessonSlug}/body.${locale}.tsx`;
    const key = findLoaderKey(opts.inputs.quizQuestionsLoaders, suffix);
    if (!key) {
      const fallback = `/${lessonSlug}/body.${opts.baseLocale}.tsx`;
      const fallbackKey = findLoaderKey(
        opts.inputs.quizQuestionsLoaders,
        fallback,
      );
      if (!fallbackKey) {
        throw new Error(
          `content: no quiz questions loader for lesson "${lessonSlug}" in ${locale} or ${opts.baseLocale}`,
        );
      }
      return opts.inputs.quizQuestionsLoaders[fallbackKey]!();
    }
    return opts.inputs.quizQuestionsLoaders[key]!();
  }

  async function loadStarter(starterId: string): Promise<IndexedStarter> {
    const index = getContentIndex(opts.baseLocale);
    const starter = index.starters[starterId];
    if (!starter) {
      throw new Error(`content: unknown starter id "${starterId}"`);
    }
    return starter;
  }

  async function loadCompletedProject(
    id: string,
  ): Promise<IndexedCompletedProject> {
    const index = getContentIndex(opts.baseLocale);
    const project = index.completedProjects[id];
    if (!project) {
      throw new Error(`content: unknown completed-project id "${id}"`);
    }
    return project;
  }

  return {
    getContentIndex,
    findLesson,
    loadLessonBody,
    loadQuizQuestions,
    loadStarter,
    loadCompletedProject,
  };
}
