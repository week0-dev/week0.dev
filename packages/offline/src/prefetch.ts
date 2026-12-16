// TODO (Wave 5, phase 04): background prefetch orchestration.
//
// This file ships the type signatures for the prefetcher API so
// consumers can refer to them, but the implementations are stubs.
// Wave 5 wires them up with `PrefetchCtx` (bundleManifest + assetsFor()
// + allLessons) and the lesson/chapter/unit traversal logic.
//
// Leaving the API shape visible here helps Wave 5 start from a
// stable contract: the function names + priority hints are known,
// only the implementations change.

import type { BundleKind } from "@week0/kv/keys";
import type { FetchThroughOpts } from "./fetch-through";

export type LessonAssets = {
  bodyChunkUrl: string;
  deferredChunkUrls: readonly string[];
  assetUrls: readonly string[];
};

export type PrefetchCtx = {
  bundleManifest: Record<BundleKind, string>;
  assetsFor: (lessonId: string, locale: string) => LessonAssets | null;
  allLessons: ReadonlyArray<{ lessonId: string; locale: string }>;
};

export type PrefetchOpts = {
  priority?: FetchThroughOpts["priority"];
  onProgress?: FetchThroughOpts["onProgress"];
  signal?: AbortSignal;
};

function notImplemented(name: string): never {
  throw new Error(
    `@week0/offline/prefetch: ${name} is not implemented yet — Wave 5 lands it.`,
  );
}

export async function prefetchLesson(
  _ctx: PrefetchCtx,
  _lessonId: string,
  _locale: string,
  _opts?: PrefetchOpts,
): Promise<void> {
  notImplemented("prefetchLesson");
}

export async function prefetchChapter(
  _ctx: PrefetchCtx,
  _unitSlug: string,
  _chapterSlug: string,
  _locale: string,
  _opts?: PrefetchOpts,
): Promise<void> {
  notImplemented("prefetchChapter");
}

export async function prefetchUnit(
  _ctx: PrefetchCtx,
  _unitSlug: string,
  _locale: string,
  _opts?: PrefetchOpts,
): Promise<void> {
  notImplemented("prefetchUnit");
}

export async function prefetchAll(
  _ctx: PrefetchCtx,
  _locale: string,
  _opts?: PrefetchOpts,
): Promise<void> {
  notImplemented("prefetchAll");
}

export function startBackgroundBundlePrefetch(
  _ctx: PrefetchCtx,
  _opts?: PrefetchOpts,
): void {
  // No-op stub. Wave 5 kicks off low-priority JDK + WPILib prefetch
  // on app boot so a subsequent code-lesson visit is a zero-network hit.
}
