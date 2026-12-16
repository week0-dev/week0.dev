# Phase 04 — per-lesson asset enumeration + rewritten prefetcher

## Context

Phases 01–03 built the primitives: lazy loaders on content, typed IndexedDB
tables in offline. This phase ties them together so "download this lesson" means
one declarative call that pulls every asset — body chunk, deferred component
chunks, starter files, dependency bundles, recording audio+events — into the
right IDB table.

Today's prefetcher (`web/src/offline/prefetcher.ts`) calls
`router.preloadRoute()` to warm the route chunk + loader data, then sends a
`PREFETCH` message to the SW for the lesson's R2 bundle URLs (from
`lesson-deps.ts`, hand-mapped by variant). That's half the story — it doesn't
touch recordings, doesn't guarantee IDB persistence, and the variant→bundle
mapping is duplicated with the one that will live in
`@week0/metadata/bundle-deps.ts` after phase 01.

## End state

- **Asset descriptor on content.** `content.lessonAssets(lesson, locale)`
  returns everything a lesson needs to be fully functional offline:
  ```ts
  type LessonAssets = {
    lessonId: string;
    locale: string;
    bodyChunkUrl: string;
    deferredChunkUrls: readonly string[]; // from manifest; empty for most
    starterChunkUrls: readonly string[]; // one per file in the starter
    assetUrls: readonly string[]; // body-referenced images etc
    bundles: readonly BundleKind[]; // from bundlesForKind(lesson.kind), per-lesson override
    recordingId?: string; // if lesson.recording is set
  };
  ```
  URLs read from the build-time `/lesson-manifest.json` (phase 02). In dev the
  manifest is absent — `lessonAssets()` returns a graceful subset (bundles +
  recordingId only; body/deferred chunks are fetched by the SW's SWR just fine
  during dev).
- **Chapter + unit rollups:**
  `content.chapterAssets(unitSlug, chapterSlug, locale)` and
  `content.unitAssets(unitSlug, locale)` return `LessonAssets[]` by iterating
  the index.
- **New prefetcher API.** Four entry points:
  ```ts
  prefetchLesson(ctx, assets): Promise<void>
  prefetchChapter(ctx, unitSlug, chapterSlug): Promise<void>
  prefetchUnit(ctx, unitSlug): Promise<void>
  prefetchAll(ctx): Promise<void>
  ```
  Each returns a progress stream
  `{ step: 'body' | 'bundle' | 'recording' | 'starter' | 'asset'; bytes: number; total: number }`
  through an `onProgress` callback. Dependencies auto-walk — calling
  `prefetchLesson` for a `simulate` lesson pulls ristretto, jdk, wpilib, and
  practice-field bundles without the caller listing them.
- **IDB is the destination.** The prefetcher calls
  `offline.bundles.getBundle(kind, sha)`, `offline.recordings.getRecording(id)`,
  and `offline.lessonBodies.ensureLessonCached(lessonId, locale, urls)`. No SW
  `PREFETCH` message passing.
- **SW routes lesson chunks through IDB.** The SW's fetch handler gains a new
  route (registered _before_ the existing script SWR route) that, for any URL
  matching a `url_index` row, reads bytes from the lesson_bodies row and serves
  them as a `Response`. On miss, falls through to normal handling. The SW is now
  an IDB consumer for lesson-shaped URLs; everything else (images, fonts, HTML,
  non-lesson scripts, bundle URLs, recording blob URLs) stays on today's
  strategies.
- **Route-level prefetch during idle stays.** The forward-walk
  `startAggressivePrefetch()` behavior stays — it calls `prefetchLesson()` with
  a lean config (`bundles: false`, bodies only) so it doesn't eagerly pull 150
  MB of JDK for a reading lesson the user is just scrolling past. User-initiated
  "download" from the OfflineModal uses the full config.

## File-by-file

### `@week0/metadata/content-namespace.ts` additions

`lessonAssets()` / `chapterAssets()` / `unitAssets()` move onto the namespace.
Their implementation reads the lesson-manifest at module load via a
`fetch("/lesson-manifest.json")` served from the Vite-plugin-emitted asset:

```ts
// Module-scoped singleton; resolves to an empty manifest in dev.
const manifestPromise: Promise<LessonManifest> =
  typeof fetch !== "undefined"
    ? fetch("/lesson-manifest.json")
        .then((r) => (r.ok ? r.json() : EMPTY_MANIFEST))
        .catch(() => EMPTY_MANIFEST)
    : Promise.resolve(EMPTY_MANIFEST);

export async function lessonAssets(
  lesson: IndexedLesson,
  locale: string,
): Promise<LessonAssets> {
  const manifest = await manifestPromise;
  const entry = findInManifest(manifest, lesson.id);
  return {
    lessonId: lesson.id,
    locale,
    bodyChunkUrl: entry?.bodyChunkUrl ?? "",
    deferredChunkUrls: entry?.deferredChunkUrls ?? [],
    starterChunkUrls: entry?.starterChunkUrls ?? [],
    assetUrls: entry?.assetUrls ?? [],
    bundles: lesson.bundles ?? bundlesForKind(lesson.kind),
    recordingId: (lesson as { recording?: string }).recording,
  };
}
```

### Prefetcher moves into `@week0/offline/prefetch.ts`

Current `web/src/offline/prefetcher.ts` (180 lines of route-preload bookkeeping)
gets rewritten and relocated into the package so the offline-related surface
area lives in one place. After this phase `web/src/offline/` holds only:

- `sw.ts` — the Vite PWA entry (unmovable, it's an entrypoint).
- `hooks.ts` — Solid reactivity wrappers around `offline.*` list functions (new,
  extracted from today's `status.ts`).
- `install-prompt-store.ts` — PWA install prompt UX, orthogonal.

The rest of today's `web/src/offline/` (`prefetcher.ts`, `lesson-deps.ts`,
`size-manifest.ts`, `status.ts`) is gone.

New `packages/offline/src/prefetch.ts`:

```ts
// packages/offline/src/prefetch.ts
import * as bundles from "./bundles";
import * as recordings from "./recordings";
import * as lessonBodies from "./lesson-bodies";
import type { BundleKind } from "@week0/kv/keys";

export type PrefetchCtx = {
  // Current channel manifest. Caller (web/) reads this from
  // sessionStorage; the package stays side-effect-free.
  bundleManifest: Record<BundleKind, string>;
  // Resolves lesson → asset descriptor. Injected so prefetch.ts
  // doesn't depend on @week0/content directly (avoids a cycle:
  // @week0/content already depends on @week0/metadata, and metadata
  // may want to call back into offline for status. Keep this one-way).
  assetsFor: (lessonId: string, locale: string) => Promise<LessonAssets>;
  // All lessons in reading order; used by prefetchAll and bundle
  // prefetch's forward walk.
  allLessons: Iterable<{ lessonId: string; locale: string }>;
  priority?: "low" | "high";
  onProgress?: ProgressFn;
};

export async function prefetchLesson(
  assets: LessonAssets,
  ctx: PrefetchCtx,
): Promise<void> {
  const tasks: Promise<void>[] = [];
  for (const kind of assets.bundles) {
    const sha = ctx.bundleManifest[kind];
    if (!sha) continue;
    // Each bundle is one tar file; prefetch its canonical file.
    tasks.push(
      bundles
        .getBundle(kind, sha, {
          priority: ctx.priority ?? "high",
          onProgress: (b, t) =>
            ctx.onProgress?.({
              step: "bundle",
              lessonId: assets.lessonId,
              kind,
              bytes: b,
              total: t,
            }),
        })
        .then(() => void 0),
    );
  }
  if (assets.recordingId) {
    tasks.push(recordings.getRecording(assets.recordingId).then(() => void 0));
  }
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
          priority: ctx.priority ?? "high",
          onProgress: (b, t) =>
            ctx.onProgress?.({
              step: "body",
              lessonId: assets.lessonId,
              bytes: b,
              total: t,
            }),
        },
      )
      .then(() => void 0),
  );
  await Promise.all(tasks);
}

export async function prefetchChapter(
  unitSlug: string,
  chapterSlug: string,
  ctx: PrefetchCtx,
): Promise<void>;
export async function prefetchUnit(
  unitSlug: string,
  ctx: PrefetchCtx,
): Promise<void>;
export async function prefetchAll(ctx: PrefetchCtx): Promise<void>;

// Background bundle warmup — walks the lesson plan forward from the
// current lesson. On each idle tick, resolves the next lesson's
// asset descriptor and fires a low-priority bundle fetch for each
// of its `bundles[]`. The `offline.bundles.getBundleFile` in-flight
// dedup means the same (kind, sha, file) won't be fetched twice if
// subsequent lessons share bundles (which they almost always do —
// `ristretto` and `jdk` repeat across every code lesson).
//
// If the user navigates to a bundle mid-prefetch, the route loader
// calls `getBundleFile(..., { priority: "high" })` which joins the
// in-flight Promise. Simple; no cancellation, no queue abstraction.
export function startBackgroundBundlePrefetch(
  ctx: PrefetchCtx & {
    fromLesson: { unitSlug: string; chapterSlug: string; lessonSlug: string };
  },
): () => void {
  // returns a cancel fn
  let cancelled = false;
  const walk = async () => {
    for (const { lessonId, locale } of iterForward(
      ctx.allLessons,
      ctx.fromLesson,
    )) {
      if (cancelled) return;
      await runOnIdle();
      if (cancelled) return;
      const assets = await ctx.assetsFor(lessonId, locale);
      // Fire-and-forget: each bundle resolves on its own.
      for (const kind of assets.bundles) {
        const sha = ctx.bundleManifest[kind];
        if (sha) void bundles.getBundle(kind, sha, { priority: "low" });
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
        requestIdleCallback?: (cb: () => void, opts?: object) => void;
      }
    ).requestIdleCallback;
    if (ric) ric(() => resolve(), { timeout: 2000 });
    else window.setTimeout(resolve, 500);
  });
}
```

### `web/`-side wiring

The web app passes its `PrefetchCtx` at call sites — small boilerplate but keeps
`@week0/offline` free of `sessionStorage`/`Paraglide`/router dependencies:

```ts
// web/src/offline/hooks.ts
import { content } from "@week0/content";
import * as offline from "@week0/offline";
import { getLocale } from "~/paraglide/runtime";

export function prefetchContext(overrides?: Partial<PrefetchCtx>): PrefetchCtx {
  const locale = getLocale();
  return {
    bundleManifest: readSessionManifest(),
    assetsFor: (lessonId, loc) => content.lessonAssets(lessonId, loc),
    allLessons: [...content.iterLessons(content.index.get(locale))].map(
      (h) => ({ lessonId: h.lesson.id, locale }),
    ),
    ...overrides,
  };
}
```

Route loader:

```ts
const assets = await content.lessonAssets(hit.lesson.id, locale);
const Body = await content.loadLessonBody(hit.lesson.id, locale);
// Fire-and-forget: prefetch this lesson's bundles at high priority
// (user is about to need them). The in-flight dedup means if
// background prefetch already started one at low priority, this
// call joins the same Promise.
void offline.prefetchLesson(assets, prefetchContext({ priority: "high" }));
return { ...progressData, Body };
```

Root route (`web/src/routes/__root.tsx`) `onMount`:

```ts
onMount(() => {
  if (isServer) return;
  // Walk forward from the home page's "next lesson" (or from the
  // current lesson if we're on a lesson route). Low-priority
  // bundle prefetch fires on idle.
  const start = currentLessonOrFirst();
  offline.startBackgroundBundlePrefetch({
    ...prefetchContext({ priority: "low" }),
    fromLesson: start,
  });
});
```

Progress shape stays flat: `{ step, lessonId, kind?, bytes, total }` so the UI
(phase 05) can aggregate.

### Route loader

Covered above in "`web/`-side wiring" — `loader()` awaits
`content.loadLessonBody()`, fires a high-priority `offline.prefetchLesson()`,
returns `Body` in the loader payload.

`hit.lesson.Body` goes away (phase 02 already removed it from `IndexedLesson`);
phase 06 updates every call site that today reads `lesson.Body`.

### `web/src/offline/*` — slim down

After this phase, `web/src/offline/` contains only:

- `sw.ts` — Vite PWA entry (SW build output).
- `hooks.ts` — Solid reactivity wrappers + `prefetchContext()` factory.
- `install-prompt-store.ts` — PWA install UX.

Deleted:

- `prefetcher.ts` — moved into `@week0/offline/prefetch.ts`.
- `lesson-deps.ts` — variant→bundles mapping lives in
  `@week0/metadata/bundle-deps.ts` (phase 01); the SW-message
  `requestSWPrefetch()` is gone.
- `size-manifest.ts` — folded into `@week0/content`'s `lessonAssets()` which
  reads the expanded `/lesson-manifest.json`.
- `status.ts` — Solid hooks move into `web/src/offline/hooks.ts` (same file as
  `prefetchContext()`) and call `offline.bundles.listBundles()` /
  `offline.lessonBodies.listCachedLessons()` /
  `offline.recordings.listRecordings()` directly.

### `web/src/offline/sw.ts` — gains IDB-first routes for lesson chunks and bundles

Existing strategies for CSS/wasm/images/fonts/HTML stay. The script SWR route
stays for non-lesson scripts. Workbox's `bundles` CacheFirst rule
(`sw.ts:86-98`) is **removed** — `@week0/offline` owns bundle bytes. Two new
routes registered _before_ the script route:

**1. `/api/bundles/<kind>/<sha>/<file>` — single source of truth**

```ts
import { bundles } from "@week0/offline";
import type { BundleKind } from "@week0/kv/keys";

const BUNDLE_URL_RE = /^\/api\/bundles\/([^/]+)\/([a-f0-9]{8,32})\/(.+)$/;

registerRoute(
  ({ url }) =>
    url.origin === self.location.origin && BUNDLE_URL_RE.test(url.pathname),
  async ({ event }) => {
    const m = BUNDLE_URL_RE.exec(new URL(event.request.url).pathname)!;
    const [, kind, sha, file] = m;
    const { bytes, mime } = await bundles.getBundleFile(
      kind as BundleKind,
      sha,
      file,
    );
    return new Response(bytes, {
      headers: {
        "content-type": mime,
        // Sha-content-addressed URL → immutable response.
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  },
);
```

`getBundleFile()` checks IDB first; on miss it fetches from the network (which
bypasses this SW handler for its own request — no loop), writes the row, returns
bytes. Bundle bytes now live in exactly one place: `offline.bundles` IDB table.
The Workbox `bundles` cache (`sw.ts:86-98`) is deleted.

**2. Lesson chunk route**

```ts
import { lessonBodies } from "@week0/offline";

registerRoute(
  ({ url, request }) =>
    url.origin === self.location.origin && request.destination === "script",
  async ({ event }) => {
    const hit = await lessonBodies.findByUrl(event.request.url);
    if (hit) {
      return new Response(hit.bytes, {
        headers: {
          "content-type": hit.mime,
          "cache-control": "public, max-age=31536000, immutable",
        },
      });
    }
    // Fall through to SWR for non-lesson scripts.
    return new StaleWhileRevalidate({
      cacheName: "lesson-assets",
      plugins: [broadcast],
    }).handle({ event, request: event.request });
  },
);
```

Delete the `PREFETCH` message handler (`sw.ts:151-165`) — the prefetcher no
longer talks to the SW.

IDB access from SW context works (service workers have `indexedDB` globally;
same-origin DB). `@week0/offline/db.ts` opens the same DB whether called from
the main thread or the SW; both see the same rows because IDB is origin-scoped.

**Install hook:** the SW doesn't need to preload the manifest — it calls
`findByUrl(url)` on every script request, which does a direct IDB point-lookup
on the `url_index` store (O(log n) on the URL-keyed index). No lesson manifest
sync into SW memory required.

**Race on first write:** a user's prefetch may be writing a row for lesson X
_while_ the route loader on another tab is already importing X's body chunk. The
route-loader path goes `import()` → browser fetch → SW fetch handler →
`findByUrl()`. If the row isn't written yet, `findByUrl()` misses and the SWR
fallback fetches from network — correct. The in-flight prefetch will later
overwrite the row; next load hits IDB. No locking needed.

### SSR interaction

`content.lessonAssets()` reads `/lesson-manifest.json` via `fetch()`, which runs
on the server too (Cloudflare Workers has `fetch`). The manifest is a build
asset — serve it with a `Cache-Control: public, max-age=86400` header from the
Worker, which TanStack Start does automatically for assets under `/public/`. For
dev, the manifest is absent; `lessonAssets()` returns the graceful fallback
(bundles + recording only). The route loader still works in both environments.

## Verification

- Load the splash page. Wait a few seconds (idle time). DevTools IDB: `bundles`
  store already has `ristretto` and `jdk` rows — these were pulled by
  `startBackgroundBundlePrefetch` at `low` priority before the user clicked
  anything. Network tab shows the fetches with Priority column = Low.
- Open a `code` lesson. DevTools IDB: `bundles` store contains at least
  `ristretto` and `jdk` rows. Network tab: no new bundle fetches fire (IDB hit).
  If the user opened the lesson _before_ background prefetch finished, the route
  loader's `prefetchLesson({ priority: "high" })` joins the in-flight Promise —
  one fetch, two awaiters.
- Open a `simulate` lesson. IDB: four bundle rows (ristretto, jdk, wpilib,
  practice-field).
- Open a `reading` lesson. No `/api/bundles/*` requests at all.
- From the OfflineModal, click "Download" on a chapter. Progress callback fires
  per lesson × asset. On finish, IDB rows cover every asset the chapter's
  lessons declared.
- Go offline (DevTools → Network → Offline). Open a lesson that was downloaded.
  The workbench boots, the recording plays, no network requests fire. Open a
  lesson that wasn't downloaded: fetches fail, SW serves a cached HTML shell,
  page shows a degraded state.
- `grep -rn 'from "~/offline/lesson-deps"' web/` returns empty.
- `grep -rn 'JDK_PIN\|WPILIB_PIN\|PRACTICE_FIELD_PIN' web/ packages/` returns
  empty (phase 00 should already have cleaned these up).
