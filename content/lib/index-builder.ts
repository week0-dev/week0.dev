import type { Component } from "solid-js";
import { parseSegment } from "@week0/metadata/naming";
import {
  iterLessons,
  findLesson,
  findAdjacentLessons,
  findNextMatchingLesson,
} from "@week0/metadata/tree";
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

export { iterLessons, findLesson, findAdjacentLessons, findNextMatchingLesson };
export type { LessonLocation } from "@week0/metadata/tree";

type NonQuizLessonDef = Exclude<LessonDef, QuizLessonDef>;

export type IndexedLessonBase = {
  order: number;
  slug: string;
};

// Everything is eagerly loaded. We tried per-lesson code splitting for
// bodies via dynamic imports, but a dynamic-imported Component (or JSX
// question array) is not serializable through Solid's hydration script,
// so SSR would render the real body while the client first paint fell
// back to a loading state → hydration mismatch. All lesson bodies
// across both current units weigh ~12 KB combined, so eager shipping
// is cheap; the real code-split-worth deps (Monaco, compiler wasm,
// R2 bundles) already split on their own.
export type IndexedNonQuizLesson = NonQuizLessonDef &
  IndexedLessonBase & { Body: Component };

export type IndexedQuizLesson = QuizLessonDef &
  IndexedLessonBase & { questions: readonly QuizQuestion[] };

export type IndexedLesson = IndexedNonQuizLesson | IndexedQuizLesson;
export type IndexedChapter = ChapterDef & {
  order: number;
  slug: string;
  lessons: IndexedLesson[];
};
export type IndexedUnit = Omit<UnitDef, "sections"> & {
  order: number;
  slug: string;
  chapters: IndexedChapter[];
  /** Short course description, authored in a sibling `blurb.<locale>.mdx`
   * next to `unit.<locale>.ts`. Rendered on the home page and course detail
   * page. */
  Blurb: Component;
  /** Raw markdown source of `Blurb`, used by `/llms.txt` which serves
   * plain text. */
  blurbMarkdown: string;
  /** Optional unit preview — rendered on the course detail page. Resolved
   * from a sibling `preview.<locale>.mdx` next to `unit.<locale>.ts`.
   * Author populates however they like (prose, snippets, screenshots). */
  Preview?: Component;
  /** Phase headers interleaved into the course detail page. Always present
   * (empty when the author didn't declare any). Sections whose
   * `beforeChapter` doesn't resolve to a chapter in this unit are dropped
   * at index time with a dev-mode warning. */
  sections: readonly UnitSectionDef[];
  /** Static aggregates, pre-computed so renderers don't re-sum per frame. */
  totals: {
    lessonCount: number;
    /** Sum of all lessons' `estMinutes`; `undefined` iff no lesson in the
     * unit carries an estimate at all. Partial coverage sums what it has. */
    estMinutes: number | undefined;
  };
};

export type IndexedStarter = StarterDef & {
  /** path (basename) → raw file content, loaded via ?raw at build time. */
  contents: Record<string, string>;
};

export type IndexedCompletedProject = CompletedProjectDef & {
  /** path (basename) → raw file content, loaded via ?raw at build time. */
  contents: Record<string, string>;
};

export type ContentIndex = {
  units: IndexedUnit[];
  starters: Record<string, IndexedStarter>;
  completedProjects: Record<string, IndexedCompletedProject>;
};

// All globs below are symmetric: sidecar `.<locale>.ts` files for metadata
// (eager, tiny), body files (lazy) for per-lesson code splits. Paths are
// relative to this file inside the content package.
const unitModules = import.meta.glob<UnitDef>("../units/*/unit.*.ts", {
  eager: true,
  import: "default",
});

// Required per-unit blurb (short description) shown on the home page and
// course detail page. Sibling of `unit.<locale>.ts`. MDX so authors can
// inline links / emphasis; the raw markdown source is also picked up as
// `?raw` for `/llms.txt`.
const unitBlurbs = import.meta.glob<Component>("../units/*/blurb.*.mdx", {
  eager: true,
  import: "default",
});
const unitBlurbSources = import.meta.glob<string>("../units/*/blurb.*.mdx", {
  eager: true,
  query: "?raw",
  import: "default",
});

// Optional per-unit preview body for the course detail page. Sibling of
// `unit.<locale>.ts`. Prose-heavy courses use MDX; layout-heavy courses
// (side-by-side code panels, custom grids) use TSX. If both exist for a
// locale, TSX wins — see `collectBuckets`.
const unitPreviews = import.meta.glob<Component>("../units/*/preview.*.mdx", {
  eager: true,
  import: "default",
});
const unitPreviewsTsx = import.meta.glob<Component>(
  "../units/*/preview.*.tsx",
  { eager: true, import: "default" },
);
const chapterModules = import.meta.glob<ChapterDef>(
  "../units/*/*/chapter.*.ts",
  { eager: true, import: "default" },
);

// Lesson meta lives one directory deeper (per-lesson folder).
// Discriminator: the parent is `NN-lessonslug/`, so the glob matches
// `*/*/NN-slug/meta.<locale>.ts`.
const lessonMetas = import.meta.glob<LessonDef>("../units/*/*/*/meta.*.ts", {
  eager: true,
  import: "meta",
});

// Reading / code / sim body (eager — renders inline in SSR HTML).
const lessonBodies = import.meta.glob<Component>("../units/*/*/*/body.*.mdx", {
  eager: true,
  import: "default",
});

// Quiz questions (eager). Default export is readonly QuizQuestion[].
const quizQuestions = import.meta.glob<readonly QuizQuestion[]>(
  "../units/*/*/*/body.*.tsx",
  { eager: true, import: "default" },
);

const starterModules = import.meta.glob<StarterDef>(
  "../starters/*/*/starter.ts",
  { eager: true, import: "default" },
);
const starterFiles = import.meta.glob<string>(
  "../starters/*/*/*.{java,md,json,txt}",
  { eager: true, query: "?raw", import: "default" },
);

const completedProjectModules = import.meta.glob<CompletedProjectDef>(
  "../completed-projects/*/*/project.ts",
  { eager: true, import: "default" },
);
const completedProjectFiles = import.meta.glob<string>(
  "../completed-projects/*/*/*.{java,md,json,txt}",
  { eager: true, query: "?raw", import: "default" },
);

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
  blurbSourcesByLocale: Map<string, string>;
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

function collectBuckets(): {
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
        blurbSourcesByLocale: new Map<string, string>(),
        previewsByLocale: new Map<string, Component>(),
      };
      units.set(dir, b);
    }
    return b;
  };

  for (const [path, def] of Object.entries(unitModules)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[1]!, "unit");
    unitBucket(parts[0]!).byLocale.set(locale, def);
  }

  for (const [path, Blurb] of Object.entries(unitBlurbs)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[1]!, "blurb");
    unitBucket(parts[0]!).blurbsByLocale.set(locale, Blurb);
  }
  for (const [path, source] of Object.entries(unitBlurbSources)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[1]!, "blurb");
    unitBucket(parts[0]!).blurbSourcesByLocale.set(locale, source);
  }

  // MDX first, then TSX — if both exist for a locale, the TSX overwrite
  // wins. Lets a course opt into layout-heavy authoring without blocking
  // prose-first authors.
  for (const [path, Preview] of Object.entries(unitPreviews)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[1]!, "preview");
    unitBucket(parts[0]!).previewsByLocale.set(locale, Preview);
  }
  for (const [path, Preview] of Object.entries(unitPreviewsTsx)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[1]!, "preview");
    unitBucket(parts[0]!).previewsByLocale.set(locale, Preview);
  }

  for (const [path, def] of Object.entries(chapterModules)) {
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

  // Index the eagerly-loaded body/questions modules by
  // "unitDir/chapterDir/lessonDir/locale" so meta entries can grab the
  // right sibling.
  const bodyLookup = new Map<string, Component>();
  for (const [path, Body] of Object.entries(lessonBodies)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[3]!, "body");
    bodyLookup.set(`${parts[0]}/${parts[1]}/${parts[2]}/${locale}`, Body);
  }
  const questionsLookup = new Map<string, readonly QuizQuestion[]>();
  for (const [path, qs] of Object.entries(quizQuestions)) {
    const parts = segments(path);
    const { locale } = parseLocaleFile(parts[3]!, "body");
    questionsLookup.set(`${parts[0]}/${parts[1]}/${parts[2]}/${locale}`, qs);
  }

  for (const [path, def] of Object.entries(lessonMetas)) {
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
    const blurbMarkdown =
      b.blurbSourcesByLocale.get(locale) ??
      b.blurbSourcesByLocale.get(baseLocale) ??
      "";
    // Preview is optional — fall back through locale → baseLocale → undefined.
    const Preview =
      b.previewsByLocale.get(locale) ?? b.previewsByLocale.get(baseLocale);
    const { sections: declaredSections, ...rest } = def;
    unitsByDir.set(b.dir, {
      ...rest,
      order,
      slug,
      chapters: [],
      Blurb,
      blurbMarkdown,
      Preview,
      // Validated against the chapter list after chapters attach.
      sections: declaredSections ?? [],
      // Placeholder; filled after lessons attach.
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
    const base = { order: b.order, slug: b.slug };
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
  for (const [path, content] of Object.entries(starterFiles)) {
    const m = path.match(/\/starters\/[^/]+\/([^/]+)\/([^/]+)$/);
    if (!m) continue;
    const [, dirName, fileName] = m;
    const map = contentsByDir.get(dirName!) ?? {};
    map[fileName!] = content;
    contentsByDir.set(dirName!, map);
  }
  for (const [path, def] of Object.entries(starterModules)) {
    const m = path.match(/\/starters\/[^/]+\/([^/]+)\/starter\.ts$/);
    const dirName = m?.[1] ?? def.id;
    starters[def.id] = {
      ...def,
      contents: contentsByDir.get(dirName) ?? {},
    };
  }

  const completedProjects: Record<string, IndexedCompletedProject> = {};
  const completedContentsByDir = new Map<string, Record<string, string>>();
  for (const [path, content] of Object.entries(completedProjectFiles)) {
    const m = path.match(/\/completed-projects\/([^/]+\/[^/]+)\/([^/]+)$/);
    if (!m) continue;
    const [, dirName, fileName] = m;
    const map = completedContentsByDir.get(dirName!) ?? {};
    map[fileName!] = content;
    completedContentsByDir.set(dirName!, map);
  }
  for (const [path, def] of Object.entries(completedProjectModules)) {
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

export function createContentRegistry(opts: { baseLocale: string }) {
  const buckets = collectBuckets();
  const indexCache = new Map<string, ContentIndex>();

  function getContentIndex(locale: string): ContentIndex {
    let cached = indexCache.get(locale);
    if (!cached) {
      cached = buildIndex(locale, opts.baseLocale, buckets);
      indexCache.set(locale, cached);
    }
    return cached;
  }

  return { getContentIndex, findLesson };
}
