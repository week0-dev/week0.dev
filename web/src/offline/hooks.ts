// Solid-side glue for the `@week0/offline` prefetch API. Keeps the
// package free of `sessionStorage` / router / Paraglide reads by
// assembling the `PrefetchCtx` here and passing it in at every call
// site.
//
// Wave 7 adds the full offline-status hook family (`createLessonStatus`,
// `createChapterStatus`, `createUnitStatus`, `createBundleStatus`) in
// this same file. This wave only ships the prefetch context factory.

import type { BundleKind } from "@week0/kv/keys";
import { content } from "@week0/content";
import type { LessonAssets, PrefetchCtx } from "@week0/offline/prefetch";
import { getLocale } from "~/paraglide/runtime";
import { type Accessor } from "solid-js";

function readSessionManifest(): Partial<Record<BundleKind, string>> {
  if (typeof sessionStorage === "undefined") return {};
  try {
    const raw = sessionStorage.getItem("week0_bundles");
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Record<BundleKind, string>>;
    return parsed ?? {};
  } catch {
    return {};
  }
}

function enumerateLessons(
  locale: string,
): ReadonlyArray<{ lessonId: string; locale: string }> {
  const index = content.index.get(locale);
  const out: { lessonId: string; locale: string }[] = [];
  for (const unit of index.units) {
    for (const chapter of unit.chapters) {
      for (const lesson of chapter.lessons) {
        out.push({ lessonId: lesson.id, locale });
      }
    }
  }
  return out;
}

/**
 * Build a `PrefetchCtx` for the active locale. SSR-safe: on the
 * server, `sessionStorage` is undefined and the returned manifest is
 * empty, which short-circuits every bundle fetch (prefetch becomes a
 * no-op). The route loader + root route only call this on the client.
 */
export function prefetchContext(overrides?: Partial<PrefetchCtx>): PrefetchCtx {
  const locale = getLocale();
  return {
    bundleManifest: readSessionManifest(),
    assetsFor: async (lessonId, loc): Promise<LessonAssets | null> => {
      const index = content.index.get(loc);
      for (const unit of index.units) {
        for (const chapter of unit.chapters) {
          for (const lesson of chapter.lessons) {
            if (lesson.id === lessonId) {
              return content.lessonAssets(lesson, loc);
            }
          }
        }
      }
      return null;
    },
    allLessons: enumerateLessons(locale),
    ...overrides,
  };
}

// Wave 7 adds the full offline-status hook family. Until then, a stub
// `createUnitDownloadedStatus` keeps the UnitCard offline badge wired
// without regressing types. It reports "none" uniformly — the badge
// has a `Show when={total > 0}` guard so it stays hidden.
export type UnitDownloadedStatus = {
  total: number;
  cached: number;
  state: "none" | "partial" | "all";
};

export function createUnitDownloadedStatus(
  _unitSlug: Accessor<string>,
): Accessor<UnitDownloadedStatus> {
  void _unitSlug;
  return () => ({ total: 0, cached: 0, state: "none" });
}
