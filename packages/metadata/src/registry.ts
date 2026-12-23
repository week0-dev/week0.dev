import type { Component } from "solid-js";
import { parseSegment } from "./naming";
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
import { logger } from "@week0/logging";

const log = logger.child({ scope: "metadata:registry" });

export type { LessonLocation } from "./tree";

type NonQuizLessonDef = Exclude<LessonDef, QuizLessonDef>;

/**
 * Glob-free inputs for the content registry. The caller (`content/lib/index.ts`)
 * owns the `import.meta.glob` calls and hands the registry the eager metadata
 * records plus loader thunks for the deferred content.
 *
 * Metadata is kept eager because the per-locale index needs to resolve
 * every unit / chapter / lesson at build time to compute aggregates and
 * ordering. Bodies / quiz questions / starter files / completed-project
 * files are lazy (loader thunks) because they're the bulky per-lesson
 * chunks the SSR / IDB route layer wants to hand off as discrete bytes.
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
  // Static-page body loaders (faq / privacy-policy / terms-of-service):
  // path → thunk producing the MDX default-exported Solid Component.
  // Keys look like `.../content/<dir>/body.<locale>.mdx`. Optional -
  // callers that don't register static pages pass an empty record.
  staticPageLoaders?: Record<string, () => Promise<Component>>;
};

/** Public slug → on-disk directory name for static pages. */
const STATIC_PAGE_DIRS: Record<string, string> = {
  faq: "faq",
  "privacy-policy": "privacy_policy",
  "terms-of-service": "terms_of_service",
};

export type StaticPageSlug = keyof typeof STATIC_PAGE_DIRS | string;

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
type LessonBucket = {
  unitDir: string;
  chapterDir: string;
  lessonDir: string;
  order: number;
  slug: string;
  byLocale: Map<string, LessonDef>;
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
      byLocale: new Map<string, LessonDef>(),
    };
    b.byLocale.set(locale, def);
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
    const meta = pick(b.byLocale, locale, baseLocale);
    const chapter = chaptersByKey.get(`${b.unitDir}/${b.chapterDir}`)!;
    const base = {
      order: b.order,
      slug: b.slug,
      locales: [...b.byLocale.keys()] as readonly string[],
    };
    if (meta.kind === "quiz") {
      chapter.lessons.push({ ...meta, ...base });
    } else {
      chapter.lessons.push({ ...(meta as NonQuizLessonDef), ...base });
    }
  }

  const starters: Record<string, IndexedStarter> = {};
  for (const def of Object.values(inputs.starterModules)) {
    starters[def.id] = { ...def };
  }

  const completedProjects: Record<string, IndexedCompletedProject> = {};
  for (const def of Object.values(inputs.completedProjectModules)) {
    completedProjects[def.id] = { ...def };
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
          log.warn(
            `unit "${u.slug}" has section "${s.title}" anchored to "${s.beforeChapter}", which is not a chapter slug in this unit - section dropped`,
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
  // Suffix comes in slug-form (e.g. "/editor-tour/body.en.mdx") but the
  // keys carry on-disk paths with order prefixes
  // ("../units/01-intro-to-week0/01-orientation/01-editor-tour/body.en.mdx").
  // Accept a match if the key ends with `<suffix>` directly OR with an
  // order-prefixed form `-<suffix-tail>`. The suffix always starts with
  // "/<slug>/..." so we build a regex-free predicate.
  const slugAndTail = suffix.startsWith("/") ? suffix.slice(1) : suffix;
  for (const key of Object.keys(loaders)) {
    if (key.endsWith(suffix)) return key;
    // Match order-prefixed segment: `.../NN-<slug>/body.<locale>.<ext>`.
    // Walk the key's last-two segments and compare.
    const lastSlashIdx = key.lastIndexOf("/");
    if (lastSlashIdx < 0) continue;
    const parentSlashIdx = key.lastIndexOf("/", lastSlashIdx - 1);
    if (parentSlashIdx < 0) continue;
    const dirAndFile = key.slice(parentSlashIdx + 1); // `<dir>/<file>`
    const [dir, file] = dirAndFile.split("/");
    const [, ...slugTailParts] = slugAndTail.split("/");
    const expectedFile = slugTailParts.join("/");
    const expectedSlug = slugAndTail.split("/")[0];
    if (file !== expectedFile) continue;
    // `dir` is either exactly the slug or `NN-<slug>`.
    if (dir === expectedSlug) return key;
    const prefixMatch = dir?.match(/^\d+-(.+)$/);
    if (prefixMatch && prefixMatch[1] === expectedSlug) return key;
  }
  return undefined;
}

/**
 * Starter directory lookup. Each starter is authored at
 * `/content/starters/<kind>/<dir>/starter.ts` with sibling file loaders at
 * `/content/starters/<kind>/<dir>/<file>`. The `starter.id` is authored
 * freely; its mapping to `<dir>` is recovered from the module path.
 */
function buildStarterDirIndex(
  starterModules: Record<string, StarterDef>,
): Map<string, string> {
  const out = new Map<string, string>(); // id → full path under /starters/
  for (const [path, def] of Object.entries(starterModules)) {
    const m = path.match(/\/starters\/([^/]+\/[^/]+)\/starter\.ts$/);
    if (m) out.set(def.id, m[1]!);
  }
  return out;
}

function buildCompletedProjectDirIndex(
  completedProjectModules: Record<string, CompletedProjectDef>,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const [path, def] of Object.entries(completedProjectModules)) {
    const m = path.match(/\/completed-projects\/([^/]+\/[^/]+)\/project\.ts$/);
    if (m) out.set(def.id, m[1]!);
  }
  return out;
}

/**
 * Loaded starter shape - metadata plus the resolved file contents.
 * Produced by `loadStarter(id)` which awaits every `?raw` loader keyed
 * under the starter's directory.
 */
export type LoadedStarter = IndexedStarter & {
  contents: Record<string, string>;
};

export type LoadedCompletedProject = IndexedCompletedProject & {
  contents: Record<string, string>;
};

/**
 * Build a content registry from eager metadata + loader thunks. The caller
 * owns the glob resolution; this module only knows how to join the pieces.
 *
 * `getContentIndex(locale)` is memoized per locale. The async `load*`
 * helpers always hit the loader records - phase 04 replaces those thunks
 * with IDB-aware ones.
 */
export function createContentRegistry(opts: {
  baseLocale: string;
  inputs: RegistryInputs;
}) {
  const buckets = collectBuckets(opts.inputs);
  const indexCache = new Map<string, ContentIndex>();
  const starterDirs = buildStarterDirIndex(opts.inputs.starterModules);

  const completedProjectDirs = buildCompletedProjectDirIndex(
    opts.inputs.completedProjectModules,
  );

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

  async function loadStarter(starterId: string): Promise<LoadedStarter> {
    const index = getContentIndex(opts.baseLocale);
    const starter = index.starters[starterId];
    if (!starter) {
      throw new Error(`content: unknown starter id "${starterId}"`);
    }
    const dir = starterDirs.get(starterId);
    if (!dir) {
      return { ...starter, contents: {} };
    }
    const prefix = `/starters/${dir}/`;
    const entries: [string, Promise<string>][] = [];
    for (const [path, loader] of Object.entries(
      opts.inputs.starterFileLoaders,
    )) {
      const idx = path.indexOf(prefix);
      if (idx === -1) continue;
      const fileName = path.slice(idx + prefix.length);
      entries.push([fileName, loader()]);
    }
    const resolved = await Promise.all(entries.map(([, p]) => p));
    const contents: Record<string, string> = {};
    entries.forEach(([name], i) => {
      contents[name] = resolved[i]!;
    });
    return { ...starter, contents };
  }

  async function loadCompletedProject(
    id: string,
  ): Promise<LoadedCompletedProject> {
    const index = getContentIndex(opts.baseLocale);
    const project = index.completedProjects[id];
    if (!project) {
      throw new Error(`content: unknown completed-project id "${id}"`);
    }
    const dir = completedProjectDirs.get(id);
    if (!dir) {
      return { ...project, contents: {} };
    }
    const prefix = `/completed-projects/${dir}/`;
    const entries: [string, Promise<string>][] = [];
    for (const [path, loader] of Object.entries(
      opts.inputs.completedProjectFileLoaders,
    )) {
      const idx = path.indexOf(prefix);
      if (idx === -1) continue;
      const fileName = path.slice(idx + prefix.length);
      entries.push([fileName, loader()]);
    }
    const resolved = await Promise.all(entries.map(([, p]) => p));
    const contents: Record<string, string> = {};
    entries.forEach(([name], i) => {
      contents[name] = resolved[i]!;
    });
    return { ...project, contents };
  }

  async function loadStaticPage(
    slug: string,
    locale: string,
  ): Promise<Component> {
    const loaders = opts.inputs.staticPageLoaders ?? {};
    const dir = STATIC_PAGE_DIRS[slug] ?? slug;
    const suffix = `/${dir}/body.${locale}.mdx`;
    const key = findLoaderKey(loaders, suffix);
    if (!key) {
      const fallback = `/${dir}/body.${opts.baseLocale}.mdx`;
      const fallbackKey = findLoaderKey(loaders, fallback);
      if (!fallbackKey) {
        throw new Error(
          `content: no static-page loader for "${slug}" in ${locale} or ${opts.baseLocale}`,
        );
      }
      return loaders[fallbackKey]!();
    }
    return loaders[key]!();
  }

  return {
    getContentIndex,
    findLesson,
    loadLessonBody,
    loadQuizQuestions,
    loadStarter,
    loadCompletedProject,
    loadStaticPage,
  };
}
