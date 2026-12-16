# Offline rework

A multi-phase plan to flatten `@week0/content`'s public API, split lesson bodies
off the main bundle, and consolidate every IndexedDB touchpoint behind a typed
`@week0/offline` package. Each phase has its own file.

## Context

**Content is accessed a dozen different ways today.** `@week0/content` ships
eleven subpath exports (`./types`, `./define`, `./completion`, `./lesson-link`,
`./placement`, `./placement-registry`, `./site`, `./index-builder`,
`./components/*`, plus `./faq`/`./privacy-policy`/ `./terms-of-service`
one-offs). `@week0/metadata` adds four more (`./tree`, `./ids`, `./sizes`,
`./naming`). `web/src/lib/content.ts` is a hand-rolled shim that re-exports a
subset. ~30 consumer files touch these import paths in mixed combinations — the
editor package, quiz package, jsonld package, og package, offline prefetcher,
routes, SEO/alternates.

**Every piece of content is eager.** `content/lib/index-builder.ts` calls
`import.meta.glob("...", { eager: true })` for unit modules, blurbs, previews,
chapter modules, lesson metas, lesson bodies, quiz bodies, starter modules,
starter files (`?raw`), completed-project modules, and completed-project files.
Any bundle that imports `createContentRegistry` inherits every MDX body and
every starter file — so a "code" lesson's future three.js demo would ship with
the splash page.

**Offline support is fragmented.** The Workbox SW caches scripts/CSS/ wasm via
Workbox strategies, the route-level prefetcher walks lessons with
`router.preloadRoute`, a build-time Vite plugin emits `lesson-sizes.json` for
the OfflineModal, and `web/src/lib/bundles/cache.ts` is a bespoke IndexedDB
cache for runtime bundles. Recording audio is a presigned R2 URL fetched fresh
every page load; lesson body chunks rely on SW SWR which can be evicted. There's
no per-lesson or per-chapter download, and no "download these dependencies too"
story.

**In-flight dependency:** `bundling-changes.md` replaces committed bundle pins
with a KV-backed channel manifest. That migration bumps every bundle URL to
`/api/bundles/<kind>/<sha>/...` with sha coming from a sessionStorage manifest
injected at SSR. Our offline package keys by that same sha — when it bumps, old
rows become orphaned and GC is a separate job.

## End state

- **One import.** `import { content } from "@week0/content"` returns a single
  namespace object. No subpath exports beyond `.`. Everything (metadata, lazy
  loaders, components, contexts, define helpers, site constants) hangs off it.
- **Code lives in `@week0/metadata`.** `/content/` is authored lessons
  - **one** TypeScript file (`lib/index.ts`) that globs the lesson tree and
    passes the records to `createContent()` from metadata. Authors never touch
    code.
- **Bodies, starters, questions, completed projects are per-lesson lazy.**
  `content.loadLessonBody(id, locale)` returns `Promise<Component>`; awaited in
  the TanStack route loader so SSR/hydration see the same body (sidesteps the
  old Suspense-based failed attempt). Vite emits one chunk per `body.*.mdx`.
- **`<Defer>` wraps heavy inline components.** Author pairs with Solid `lazy()`
  to code-split three.js / canvas sims inside a body. SSR renders children
  immediately; browser renders on viewport intersection.
- **`@week0/offline` owns IndexedDB and all offline lifecycle.** A single typed
  wrapper with strictly defined tables (`bundles`, `recordings`,
  `lesson_bodies`, `url_index`) + the prefetcher
  (`prefetchLesson`/`Chapter`/`Unit`/`All` + `startBackgroundBundlePrefetch`).
  Bundling, content, the recordings server function, and **the service worker**
  all read through it. `getRecording(id)` is the single safe entrypoint — IDB
  first, presigned R2 fetch second, store on fetch, return the same shape either
  way. After the rework, `web/src/offline/` holds only the SW entry file, a thin
  Solid-hooks wrapper, and the PWA install-prompt store — everything else is in
  the package.
- **Background bundle warmup.** On splash-page `onMount`,
  `startBackgroundBundlePrefetch` walks the lesson tree forward from the user's
  current position and issues low-priority bundle fetches on
  `requestIdleCallback`. By the time the user opens a simulate lesson,
  ristretto/jdk/wpilib/practice-field are already in IDB. If the user clicks in
  mid-prefetch, the route loader's high-priority fetch joins the in-flight
  Promise (in-flight dedup in `@week0/offline/bundles`). No queue abstraction;
  browser-level `fetch` priority hints handle the network layer.
- **Lessons declare their bundle dependencies.** Default by variant (`simulate`
  → ristretto+jdk+wpilib+practice-field, `code`/`console`/ `practice`/`sim` →
  ristretto+jdk, `reading`/`quiz`/`wire` → none), with per-lesson override via
  `defineLesson({ bundles: [...] })`. Prefetching a lesson automatically pulls
  its bundles.
- **Offline UI becomes a tree.** OfflineModal shows Units (collapsible) →
  Chapters (collapsible) → Lessons, each with its own size and download button.
  Right-side panel lists dependencies required by the current selection.
  "Download all" / "Download unit" / "Download chapter" / "Download lesson" all
  route through the same `prefetch*` functions.

## Phase order

| Phase | File                                                                     | Depends on |
| ----- | ------------------------------------------------------------------------ | ---------- |
| 00    | [`../bundling-changes.md`](../bundling-changes.md)                       | —          |
| 01    | [`01-metadata-consolidation.md`](./01-metadata-consolidation.md)         | 00         |
| 02    | [`02-content-thin-globs.md`](./02-content-thin-globs.md)                 | 01         |
| 03    | [`03-offline-package-idb.md`](./03-offline-package-idb.md)               | 00         |
| 04    | [`04-lesson-assets-and-prefetch.md`](./04-lesson-assets-and-prefetch.md) | 01, 02, 03 |
| 05    | [`05-offline-ui.md`](./05-offline-ui.md)                                 | 04         |
| 06    | [`06-consumer-migration.md`](./06-consumer-migration.md)                 | 01, 02     |

Phase 00 is in-flight on its own branch; it lives one level up at
`docs/agent-output/bundling-changes.md`. Everything in this folder assumes 00
has landed (sha-addressed bundle URLs, `@week0/kv` package, sessionStorage
manifest).

Phases 01 and 03 can run in parallel after 00 lands (01 moves content code into
metadata, 03 builds the new offline package — they don't collide). Phase 02
depends on 01 because the thin content package calls `createContent()` from
metadata. Phase 04 composes 01+02+03 into runtime behavior. Phase 05 is pure UI
on top of 04. Phase 06 is the consumer sweep.

## Non-goals

- Changing `/content/` to `packages/content/`. The content tree stays at the
  repo root. Authors only ever touch files under `/content/units/`,
  `/content/starters/`, etc.
- Splitting placement tests. Placement stays eagerly loaded — the placement UI
  needs to enumerate all tests anyway, and the payload is small.
- Changing the SW's routing or cache strategies. SW keeps handling "random
  assets" (images, fonts, JS/CSS chunks). Everything structured (bundles,
  recordings, lesson bodies) goes through IDB.
- Garbage-collecting stale IDB rows after a sha bump. Content-addressed keys
  mean old rows are orphaned but cheap. GC is a follow-up if storage pressure
  shows up.
- Making the workbench SSR. Separate concern — the body-split pattern this plan
  introduces is the primitive that would unblock it, but the shell's
  `<Show when={!loading()}>` gate and Monaco's client-only nature need their own
  treatment. Follow-up plan.
