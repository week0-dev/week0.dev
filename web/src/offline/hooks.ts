// Solid-side glue for the `@week0/offline` prefetch API. Keeps the
// package free of `sessionStorage` / router / Paraglide reads by
// assembling the `PrefetchCtx` here and passing it in at every call
// site.
//
// This file also owns the offline-status hook family
// (`createLessonStatus`, `createChapterStatus`, `createUnitStatus`,
// `createBundleStatus`). They listen on the SW's `PROGRESS_CHANNEL`
// BroadcastChannel and an IDB-list refresh signal, derive status by
// checking whether every asset returned by `content.*Assets()` is
// present in IDB, and memoize via `createMemo`.

import type { BundleKind } from "@week0/kv/keys";
import { content } from "@week0/content";
import * as offline from "@week0/offline";
import type { LessonAssets, PrefetchCtx } from "@week0/offline/prefetch";
import { getLocale } from "~/paraglide/runtime";
import { PROGRESS_CHANNEL } from "./sw";
import {
  createMemo,
  createResource,
  createSignal,
  onCleanup,
  type Accessor,
} from "solid-js";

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

// --------------------------------------------------------------------
// Offline-status hook family
// --------------------------------------------------------------------
//
// Backed by a single module-scoped "revision" signal. Every broadcast
// from the SW's `PROGRESS_CHANNEL` (plus one tick after any in-process
// prefetch completes via `markOfflineChanged()`) bumps the revision;
// hooks re-read IDB lists keyed by that revision so a `CACHED` event
// re-derives per-lesson/chapter/unit status without manual plumbing.
//
// The IDB reads themselves are cheap list()s (bundles + lesson_bodies
// + recordings) that run once per revision and are shared across every
// active hook via `createResource` on the revision accessor.

const [offlineRev, setOfflineRev] = createSignal(0);

/** Bump the status revision — call from imperative download callers
 *  after a successful prefetch step if you want an instant UI refresh
 *  without waiting on the SW's BroadcastChannel ping (which only fires
 *  for Workbox-cached routes). */
export function markOfflineChanged(): void {
  setOfflineRev((r) => r + 1);
}

let channelListenerAttached = false;
function ensureChannelListener(): void {
  if (channelListenerAttached) return;
  if (typeof BroadcastChannel === "undefined") return;
  channelListenerAttached = true;
  try {
    const bc = new BroadcastChannel(PROGRESS_CHANNEL);
    bc.addEventListener("message", () => {
      setOfflineRev((r) => r + 1);
    });
    // Intentional: never close. Module-scoped singleton for the whole
    // page lifetime.
  } catch {
    channelListenerAttached = false;
  }
}

type IdbSnapshot = {
  bundleKeys: ReadonlySet<string>; // `${kind}:${sha}`
  lessonKeys: ReadonlySet<string>; // `${lessonId}@${locale}`
  recordingIds: ReadonlySet<string>;
};

const EMPTY_SNAPSHOT: IdbSnapshot = {
  bundleKeys: new Set(),
  lessonKeys: new Set(),
  recordingIds: new Set(),
};

async function snapshotIdb(): Promise<IdbSnapshot> {
  if (typeof indexedDB === "undefined") return EMPTY_SNAPSHOT;
  try {
    const [bundleRows, lessonRows, recordingRows] = await Promise.all([
      offline.bundles.listBundles(),
      offline.lessonBodies.listCachedLessons(),
      offline.recordings.listRecordings(),
    ]);
    const bundleKeys = new Set<string>();
    for (const r of bundleRows) bundleKeys.add(`${r.kind}:${r.sha}`);
    const lessonKeys = new Set<string>();
    for (const r of lessonRows) lessonKeys.add(`${r.lessonId}@${r.locale}`);
    const recordingIds = new Set<string>();
    for (const r of recordingRows) recordingIds.add(r.id);
    return { bundleKeys, lessonKeys, recordingIds };
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

/** Reactive IDB snapshot. One `createResource` shared across every
 *  consumer in the current reactive scope. Refreshes on revision bump
 *  (BroadcastChannel ping / `markOfflineChanged()`). */
function createIdbSnapshot(): Accessor<IdbSnapshot> {
  ensureChannelListener();
  const [snap] = createResource(() => offlineRev(), snapshotIdb, {
    initialValue: EMPTY_SNAPSHOT,
  });
  return () => snap() ?? EMPTY_SNAPSHOT;
}

type Tri = "none" | "partial" | "full";

function deriveStatus(cached: number, total: number): Tri {
  if (total === 0) return "none";
  if (cached === 0) return "none";
  if (cached >= total) return "full";
  return "partial";
}

/** How many "coverage points" a lesson's assets contribute to its
 *  containing-scope roll-up. Each distinct bundle kind, the lesson
 *  body row, and the recording (if any) each count 1. */
function assetTotal(a: LessonAssets): number {
  // De-dupe bundle kinds per lesson; the asset descriptor already
  // emits unique kinds, but belt-and-braces.
  const bundleKinds = new Set<BundleKind>(a.bundles);
  let total = bundleKinds.size;
  if (a.bodyChunkUrl) total += 1;
  if (a.recordingId) total += 1;
  return total;
}

function assetCached(
  a: LessonAssets,
  snap: IdbSnapshot,
  manifest: Partial<Record<BundleKind, string>>,
): number {
  let cached = 0;
  const seen = new Set<BundleKind>();
  for (const kind of a.bundles) {
    if (seen.has(kind)) continue;
    seen.add(kind);
    const sha = manifest[kind];
    if (!sha) continue;
    if (snap.bundleKeys.has(`${kind}:${sha}`)) cached += 1;
  }
  if (a.bodyChunkUrl) {
    if (snap.lessonKeys.has(`${a.lessonId}@${a.locale}`)) cached += 1;
  }
  if (a.recordingId && snap.recordingIds.has(a.recordingId)) cached += 1;
  return cached;
}

/** Resolve a lesson's asset descriptor against the active content
 *  index. SSR-safe: on the server every lookup is synchronous and
 *  returns the fallback shape. */
function resolveLessonAssets(
  lessonId: Accessor<string>,
  locale: Accessor<string>,
): Accessor<LessonAssets | null> {
  const [assets] = createResource(
    () => ({ id: lessonId(), loc: locale() }),
    async ({ id, loc }) => {
      try {
        const index = content.index.get(loc);
        for (const unit of index.units) {
          for (const chapter of unit.chapters) {
            for (const lesson of chapter.lessons) {
              if (lesson.id === id) {
                return content.lessonAssets(lesson, loc);
              }
            }
          }
        }
      } catch {
        /* graceful: no match */
      }
      return null;
    },
    { initialValue: null },
  );
  return () => assets() ?? null;
}

function resolveChapterAssets(
  unitSlug: Accessor<string>,
  chapterSlug: Accessor<string>,
  locale: Accessor<string>,
): Accessor<readonly LessonAssets[]> {
  const [assets] = createResource(
    () => ({ u: unitSlug(), c: chapterSlug(), loc: locale() }),
    async ({ u, c, loc }) => {
      try {
        return (await content.chapterAssets(u, c, loc)) ?? [];
      } catch {
        return [] as readonly LessonAssets[];
      }
    },
    { initialValue: [] as readonly LessonAssets[] },
  );
  return () => assets() ?? [];
}

function resolveUnitAssets(
  unitSlug: Accessor<string>,
  locale: Accessor<string>,
): Accessor<readonly LessonAssets[]> {
  const [assets] = createResource(
    () => ({ u: unitSlug(), loc: locale() }),
    async ({ u, loc }) => {
      try {
        return (await content.unitAssets(u, loc)) ?? [];
      } catch {
        return [] as readonly LessonAssets[];
      }
    },
    { initialValue: [] as readonly LessonAssets[] },
  );
  return () => assets() ?? [];
}

export function createLessonStatus(
  lessonId: Accessor<string>,
  locale: Accessor<string>,
): Accessor<Tri> {
  const snap = createIdbSnapshot();
  const assets = resolveLessonAssets(lessonId, locale);
  return createMemo<Tri>(() => {
    const a = assets();
    if (!a) return "none";
    const manifest = readSessionManifest();
    const total = assetTotal(a);
    const cached = assetCached(a, snap(), manifest);
    return deriveStatus(cached, total);
  });
}

export function createChapterStatus(
  unitSlug: Accessor<string>,
  chapterSlug: Accessor<string>,
  locale: Accessor<string>,
): Accessor<Tri> {
  const snap = createIdbSnapshot();
  const assets = resolveChapterAssets(unitSlug, chapterSlug, locale);
  return createMemo<Tri>(() => {
    const lessons = assets();
    if (lessons.length === 0) return "none";
    const manifest = readSessionManifest();
    let total = 0;
    let cached = 0;
    for (const a of lessons) {
      total += assetTotal(a);
      cached += assetCached(a, snap(), manifest);
    }
    return deriveStatus(cached, total);
  });
}

export function createUnitStatus(
  unitSlug: Accessor<string>,
  locale: Accessor<string>,
): Accessor<Tri> {
  const snap = createIdbSnapshot();
  const assets = resolveUnitAssets(unitSlug, locale);
  return createMemo<Tri>(() => {
    const lessons = assets();
    if (lessons.length === 0) return "none";
    const manifest = readSessionManifest();
    let total = 0;
    let cached = 0;
    for (const a of lessons) {
      total += assetTotal(a);
      cached += assetCached(a, snap(), manifest);
    }
    return deriveStatus(cached, total);
  });
}

export function createBundleStatus(
  kind: Accessor<BundleKind>,
): Accessor<"missing" | "present"> {
  const snap = createIdbSnapshot();
  return createMemo<"missing" | "present">(() => {
    const manifest = readSessionManifest();
    const sha = manifest[kind()];
    if (!sha) return "missing";
    return snap().bundleKeys.has(`${kind()}:${sha}`) ? "present" : "missing";
  });
}

// --------------------------------------------------------------------
// Legacy per-unit badge (still consumed by `web/src/components/
// UnitCard/UnitCard.tsx` for its "cached / total" chip). Mirrors
// `createUnitStatus` but surfaces lesson counts alongside the tri-state
// and remaps "full" → "all" to preserve the UnitCard's existing API.
// --------------------------------------------------------------------
export type UnitDownloadedStatus = {
  total: number;
  cached: number;
  state: "none" | "partial" | "all";
};

export function createUnitDownloadedStatus(
  unitSlug: Accessor<string>,
): Accessor<UnitDownloadedStatus> {
  const snap = createIdbSnapshot();
  const locale = () => getLocale();
  const assets = resolveUnitAssets(unitSlug, locale);
  return createMemo<UnitDownloadedStatus>(() => {
    const lessons = assets();
    if (lessons.length === 0) return { total: 0, cached: 0, state: "none" };
    const manifest = readSessionManifest();
    let total = 0;
    let cached = 0;
    for (const a of lessons) {
      total += 1;
      const lessonTotal = assetTotal(a);
      const lessonCached = assetCached(a, snap(), manifest);
      if (lessonTotal > 0 && lessonCached >= lessonTotal) cached += 1;
    }
    let state: UnitDownloadedStatus["state"];
    if (cached === 0) state = "none";
    else if (cached >= total) state = "all";
    else state = "partial";
    return { total, cached, state };
  });
}

// Re-exported so the DependenciesPanel can read the manifest directly
// without duplicating the sessionStorage parsing logic.
export { readSessionManifest };
