import type { AnyRouter } from "@tanstack/solid-router";
import { iterLessons } from "@learnrobotics/metadata/tree";
import { findLesson, getContentIndex } from "~/lib/content";
import { getLocale } from "~/paraglide/runtime";
import { logger } from "~/lib/logger";
import { requestSWPrefetch, runtimeDependenciesFor } from "./lesson-deps";

const log = logger.child({ scope: "offline.prefetch" });

export type LessonTriple = {
  unitSlug: string;
  chapterSlug: string;
  lessonSlug: string;
};

export type PrefetchProgress = {
  total: number;
  completed: number;
  current?: LessonTriple;
};

// In-flight guard so a lesson doesn't get preloaded twice in one session.
// preloadRoute itself is idempotent for loader data via staleTime, but
// avoiding the second fetch keeps network + console noise down.
const inflight = new Set<string>();

const keyOf = (t: LessonTriple) =>
  `${t.unitSlug}/${t.chapterSlug}/${t.lessonSlug}`;

function listAllLessons(): LessonTriple[] {
  const out: LessonTriple[] = [];
  for (const { unit, chapter, lesson } of iterLessons(
    getContentIndex(getLocale()),
  )) {
    out.push({
      unitSlug: unit.slug,
      chapterSlug: chapter.slug,
      lessonSlug: lesson.slug,
    });
  }
  return out;
}

function listUnitLessons(unitSlug: string): LessonTriple[] {
  const idx = getContentIndex(getLocale());
  const u = idx.units.find((x) => x.slug === unitSlug);
  if (!u) return [];
  return u.chapters.flatMap((c) =>
    c.lessons.map((l) => ({
      unitSlug,
      chapterSlug: c.slug,
      lessonSlug: l.slug,
    })),
  );
}

async function preloadOne(router: AnyRouter, t: LessonTriple): Promise<void> {
  const k = keyOf(t);
  if (inflight.has(k)) {
    log.debug({ lesson: k }, "preload: skipped (already in-flight/cached)");
    return;
  }
  inflight.add(k);
  const started = performance.now();
  try {
    await router.preloadRoute({
      to: "/units/$unitSlug/$chapterSlug/$lessonSlug",
      params: t,
    });
    // Follow up the route-chunk prefetch with the lesson's runtime
    // dependencies (R2 bundles). Fire-and-forget via the SW — it dedups
    // by URL and runs them through the /api/bundles CacheFirst rule.
    const hit = findLesson(
      getContentIndex(getLocale()),
      t.unitSlug,
      t.chapterSlug,
      t.lessonSlug,
    );
    if (hit) {
      const deps = runtimeDependenciesFor(hit.lesson.kind);
      if (deps.length > 0) {
        log.debug(
          { lesson: k, kind: hit.lesson.kind, deps: deps.length },
          "preload: dispatching dep prefetch to SW",
        );
        requestSWPrefetch(deps);
      }
    }
    log.debug(
      { lesson: k, ms: Math.round(performance.now() - started) },
      "preload: lesson chunk + loader warm",
    );
  } catch (err) {
    inflight.delete(k);
    log.warn({ lesson: k, err }, "preload: failed");
  }
}

export async function prefetchLessons(
  router: AnyRouter,
  triples: LessonTriple[],
  onProgress?: (p: PrefetchProgress) => void,
): Promise<void> {
  const total = triples.length;
  log.info({ total }, "prefetch: batch start");
  const started = performance.now();
  let completed = 0;
  for (const t of triples) {
    onProgress?.({ total, completed, current: t });
    await preloadOne(router, t);
    completed += 1;
    onProgress?.({ total, completed });
  }
  log.info(
    { total, completed, ms: Math.round(performance.now() - started) },
    "prefetch: batch done",
  );
}

export function prefetchAll(
  router: AnyRouter,
  onProgress?: (p: PrefetchProgress) => void,
): Promise<void> {
  log.info("prefetch: user requested download-all");
  return prefetchLessons(router, listAllLessons(), onProgress);
}

export function prefetchUnit(
  router: AnyRouter,
  unitSlug: string,
  onProgress?: (p: PrefetchProgress) => void,
): Promise<void> {
  log.info({ unitSlug }, "prefetch: user requested unit download");
  return prefetchLessons(router, listUnitLessons(unitSlug), onProgress);
}

// Fire-and-forget forward-walk through the current unit, used from the
// lesson route. Each preload runs on an idle callback so the user's
// active lesson always gets the main thread first.
export function startAggressivePrefetch(
  router: AnyRouter,
  from: LessonTriple,
): void {
  if (typeof window === "undefined") return;
  const idx = getContentIndex(getLocale());
  const unit = idx.units.find((u) => u.slug === from.unitSlug);
  if (!unit) return;
  const flat = unit.chapters.flatMap((c) =>
    c.lessons.map((l) => ({
      unitSlug: unit.slug,
      chapterSlug: c.slug,
      lessonSlug: l.slug,
    })),
  );
  const startAt = flat.findIndex(
    (t) =>
      t.chapterSlug === from.chapterSlug && t.lessonSlug === from.lessonSlug,
  );
  const toPrefetch = startAt >= 0 ? flat.slice(startAt + 1) : flat;
  log.info(
    {
      unitSlug: from.unitSlug,
      from: `${from.chapterSlug}/${from.lessonSlug}`,
      queued: toPrefetch.length,
    },
    "prefetch: forward-walk scheduled on idle",
  );
  const runIdle = (cb: () => void): void => {
    const ric = (
      window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: object) => void;
      }
    ).requestIdleCallback;
    if (ric) ric(cb, { timeout: 2000 });
    else window.setTimeout(cb, 500);
  };
  for (const t of toPrefetch) {
    runIdle(() => void preloadOne(router, t));
  }
}
