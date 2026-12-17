// Prefetch orchestration for lesson assets, chapters, units, and
// full-course downloads. Pulls bundles, recordings, and lesson body
// chunks into the typed IDB tables so a subsequent visit is a zero-
// network render.
//
// `PrefetchCtx` is caller-supplied: the package stays side-effect-free
// - no sessionStorage reads, no router references, no Paraglide. The
// web-side `web/src/offline/hooks.ts::prefetchContext()` factory
// assembles one for both the route loader and the root route.

import type { BundleKind } from "@week0/kv/keys";
import * as recordings from "./recordings";
import * as lessonBodies from "./lesson-bodies";
import type { FetchThroughOpts } from "./fetch-through";

/**
 * Per-lesson descriptor. Mirrors `@week0/metadata`'s `LessonAssets`
 * shape so callers can pass one through without an adapter layer; we
 * re-declare it here to avoid a package-level dependency on
 * `@week0/metadata` from `@week0/offline`.
 */
export type LessonAssets = {
  lessonId: string;
  locale: string;
  bodyChunkUrl: string;
  deferredChunkUrls: readonly string[];
  starterChunkUrls: readonly string[];
  assetUrls: readonly string[];
  bundles: readonly BundleKind[];
  recordingId?: string;
};

export type ProgressStep =
  "body" | "bundle" | "recording" | "starter" | "asset";

export type ProgressEvent = {
  step: ProgressStep;
  lessonId: string;
  kind?: BundleKind;
  bytes: number;
  total: number | null;
};

export type ProgressFn = (event: ProgressEvent) => void;

export type BundleFetcher = (
  kind: BundleKind,
  opts: {
    priority?: FetchThroughOpts["priority"];
    onProgress?: FetchThroughOpts["onProgress"];
  },
) => Promise<unknown>;

export type PrefetchCtx = {
  /** Injected bundle fetcher. In web/ this is a thin wrapper over
   *  `bundleProvider.getBundle(kind, opts)` - keeps `@week0/offline`
   *  free of a reverse dep on `@week0/bundling`. */
  getBundle: BundleFetcher;
  /** Resolves a lesson → full asset descriptor. Injected so prefetch
   *  doesn't depend on `@week0/content` directly. Returning `null` is
   *  equivalent to "not found" and causes the lesson to be skipped. */
  assetsFor: (lessonId: string, locale: string) => Promise<LessonAssets | null>;
  /** All lessons in reading order; used by `prefetchAll` and the
   *  background bundle prefetch walk. */
  allLessons: ReadonlyArray<{ lessonId: string; locale: string }>;
  /** Network priority hint passed through to every fetch. */
  priority?: FetchThroughOpts["priority"];
  /** Fires per asset progress callback. */
  onProgress?: ProgressFn;
};

async function runLessonAssets(
  assets: LessonAssets,
  ctx: PrefetchCtx,
): Promise<void> {
  const priority: FetchThroughOpts["priority"] = ctx.priority ?? "high";
  const tasks: Promise<void>[] = [];

  for (const kind of assets.bundles) {
    tasks.push(
      ctx
        .getBundle(kind, {
          priority,
          onProgress: (received, total) =>
            ctx.onProgress?.({
              step: "bundle",
              lessonId: assets.lessonId,
              kind,
              bytes: received,
              total,
            }),
        })
        .then(() => void 0)
        .catch(() => void 0),
    );
  }

  if (assets.recordingId) {
    tasks.push(
      recordings
        .getRecording(assets.recordingId)
        .then(() => void 0)
        .catch(() => void 0),
    );
  }

  // Only bother writing the lesson body row if the manifest resolved a
  // body chunk URL. In dev the manifest is absent so bodyChunkUrl is
  // empty - we skip the IDB write and let the SW's default strategies
  // handle the fetch.
  if (assets.bodyChunkUrl) {
    tasks.push(
      lessonBodies
        .ensureLessonCached(
          assets.lessonId,
          assets.locale,
          {
            bodyChunkUrl: assets.bodyChunkUrl,
            deferredChunkUrls: [
              ...assets.deferredChunkUrls,
              ...assets.starterChunkUrls,
            ],
            assetUrls: assets.assetUrls,
          },
          {
            priority,
            onProgress: (received, total) =>
              ctx.onProgress?.({
                step: "body",
                lessonId: assets.lessonId,
                bytes: received,
                total,
              }),
          },
        )
        .then(() => void 0)
        .catch(() => void 0),
    );
  }

  await Promise.all(tasks);
}

/**
 * Prefetch every asset for a single lesson. Accepts a pre-resolved
 * `LessonAssets` descriptor so the route loader can share work with a
 * background walk (the in-flight dedup in `bundles.ts` /
 * `lesson-bodies.ts` handles joined callers automatically).
 */
export async function prefetchLesson(
  assets: LessonAssets,
  ctx: PrefetchCtx,
): Promise<void> {
  await runLessonAssets(assets, ctx);
}

/**
 * Prefetch every lesson that matches `(unitSlug, chapterSlug)` in the
 * caller's `allLessons` iterable. Lesson IDs are expected to be of the
 * form `<unitSlug>/<chapterSlug>/<lessonSlug>`.
 */
export async function prefetchChapter(
  unitSlug: string,
  chapterSlug: string,
  ctx: PrefetchCtx,
): Promise<void> {
  const prefix = `${unitSlug}/${chapterSlug}/`;
  const members = ctx.allLessons.filter((l) => l.lessonId.startsWith(prefix));
  await Promise.all(
    members.map(async ({ lessonId, locale }) => {
      const assets = await ctx.assetsFor(lessonId, locale);
      if (!assets) return;
      await runLessonAssets(assets, ctx);
    }),
  );
}

export async function prefetchUnit(
  unitSlug: string,
  ctx: PrefetchCtx,
): Promise<void> {
  const prefix = `${unitSlug}/`;
  const members = ctx.allLessons.filter((l) => l.lessonId.startsWith(prefix));
  await Promise.all(
    members.map(async ({ lessonId, locale }) => {
      const assets = await ctx.assetsFor(lessonId, locale);
      if (!assets) return;
      await runLessonAssets(assets, ctx);
    }),
  );
}

export async function prefetchAll(ctx: PrefetchCtx): Promise<void> {
  await Promise.all(
    ctx.allLessons.map(async ({ lessonId, locale }) => {
      const assets = await ctx.assetsFor(lessonId, locale);
      if (!assets) return;
      await runLessonAssets(assets, ctx);
    }),
  );
}

type StartLessonId =
  string | { unitSlug: string; chapterSlug: string; lessonSlug: string };

function toLessonId(start: StartLessonId): string {
  if (typeof start === "string") return start;
  return `${start.unitSlug}/${start.chapterSlug}/${start.lessonSlug}`;
}

/**
 * Background bundle warmup. Walks the lesson plan forward from `fromLesson`
 * and fires low-priority bundle fetches on each idle tick. Repeated
 * calls for the same `(kind, sha)` short-circuit via the in-flight
 * dedup in `@week0/offline/bundles`; a subsequent high-priority
 * `prefetchLesson` call joins the same Promise.
 *
 * Returns a cancel fn; the caller can stop the walk if the user
 * navigates away from the course entirely.
 */
export function startBackgroundBundlePrefetch(
  ctx: PrefetchCtx & { fromLesson: StartLessonId },
): () => void {
  let cancelled = false;
  const startId = toLessonId(ctx.fromLesson);

  const lessons = ctx.allLessons;
  const startAt = lessons.findIndex((l) => l.lessonId === startId);
  // If the start isn't in the list, walk from the beginning. Handles
  // splash-page bootstrap where the "current lesson" is really the
  // first lesson in the index.
  const forward = startAt >= 0 ? lessons.slice(startAt) : lessons;

  const walk = async () => {
    for (const { lessonId, locale } of forward) {
      if (cancelled) return;
      await runOnIdle();
      if (cancelled) return;
      let assets: LessonAssets | null = null;
      try {
        assets = await ctx.assetsFor(lessonId, locale);
      } catch {
        continue;
      }
      if (!assets) continue;
      for (const kind of assets.bundles) {
        // Fire-and-forget. BundleProvider's internal lock + IDB-first
        // path handles dedup across tabs AND within the tab - a later
        // high-priority call joins the same lock holder (or finds the
        // bytes already in IDB).
        void ctx
          .getBundle(kind, { priority: ctx.priority ?? "low" })
          .catch(() => void 0);
      }
    }
  };
  void walk();
  return () => {
    cancelled = true;
  };
}

function runOnIdle(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  return new Promise((resolve) => {
    const ric = (
      window as Window & {
        requestIdleCallback?: (
          cb: () => void,
          opts?: { timeout?: number },
        ) => void;
      }
    ).requestIdleCallback;
    if (ric) ric(() => resolve(), { timeout: 2000 });
    else window.setTimeout(resolve, 500);
  });
}
