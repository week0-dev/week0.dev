# Phase 8 — `@week0/offline` package + lesson asset graph

**Status:** planned
**Depends on:** — (independent of the workbench-rewrite phases; touches
`web/`, `packages/metadata`, every `packages/editor/src/Variants/*` that
seeds a VFS or fetches a bundle)

## Context

The "Offline access" modal in the TopBar works by walking the content
tree and calling `router.preloadRoute` for every lesson, plus a single
hardcoded `postMessage({ type: "PREFETCH", urls: [/api/bundles/jdk/<pin>] })`
nudge to the service worker for lessons whose `kind` is `code | sim |
simulate`. That covers the lesson route chunk and (incidentally, because
the SW routes also cover wasm + bundles) the JDK bundle when the user has
already visited any code lesson in the session. It does not cover:

- the locale body chunk when the user is on `/pirate` (the size manifest
  is measured against `.en.mdx`; the prefetcher's locale lookup only
  affects the content index, not which body chunk warms)
- `@week0/runtime` wasm + `@week0/teavm-compiler` artifacts on a cold
  "download this unit" — they'd only arrive when a lesson actually runs
- any R2 bundle other than JDK (there are none today, but library pins,
  WPILib tarballs, extra wasm are all on the horizon and there's no
  place for them to be declared)
- starter files (`content/starters/*`) that seed CodeRunner's VFS
- snippet files (`content/snippets/*`) referenced from lesson prose
- completed-project files (`content/completed-projects/*`) used by
  lessons that show reference implementations
- hardware fixtures (circuit JSON + device caricature assets) for `wire`
  and `simulate` lessons
- figure assets referenced from MDX via `<img src="/content/...">`
  rather than imported through the chunk graph

And the modal has the bug the user hit on 2026-12-07 — see the
[Bug observed before this plan](#bug-observed-before-this-plan) section.
The build-time manifest and the prefetcher are also split across
`web/vite-plugins/lesson-size-manifest.ts` and `web/src/offline/`, so
there's no single place where "what does a lesson need offline" is
defined.

The commitment is: extract everything under `web/src/offline/` into
`packages/offline` as `@week0/offline`, give it a strategy-registry
shape so each lesson kind declares its full asset graph in one place,
and move the per-variant asset knowledge (VFS seed files, bundle pins,
figure globbing) next to the variant that owns it. Headless core in
`packages/offline`; the `OfflineModal` Solid component stays in `web/`
(it reads context — `useRouter`, paraglide `m.*`, the install-prompt
store) and composes the headless pieces.

## Design decisions (pinned)

- **Build-time graph.** The asset graph is computed at build time and
  emitted as `dist/client/lesson-asset-graph.json`, sibling to the
  existing `lesson-sizes.json`. Runtime just reads the JSON; no
  `registerAssetSource` side-effect ordering, no runtime mutation of a
  shared map, no barrel file. Each variant exports a *pure* collector
  function (`(lesson: LessonDef) => AssetRef[]`) that is imported by the
  Vite plugin during `generateBundle` and run over every lesson in the
  content index. The collectors are plain TypeScript, no Solid, no
  `window` — they work in Node (plugin) and in the browser (tests). A
  thin runtime registry still exists for dev-mode lessons that aren't
  in the baked graph, falling back to the in-process collectors with
  the same imports.
- **Opportunistic PWA caching is preserved.** The Workbox SW routes in
  `sw.ts` keep their current shape — lessons the user navigates to
  without pressing "Download" still cache naturally. The "Download"
  flow is an explicit, foregrounded version of the same fetches, not
  a replacement. The download *status* badge reflects both paths: a
  unit shows "cached" if its asset graph has landed in any cache,
  whether that happened through navigation or an explicit download.
- **Invalidation falls out of content-addressing.** Route chunks are
  content-hashed by Vite, R2 bundles are pinned (`JDK_PIN`,
  future-pin, …), starter/snippet URLs are per-starter-id and
  rebuilt when their source files change (Vite surfaces the content
  hash in the emitted URL). A new deploy publishes a new
  `lesson-asset-graph.json`; its URLs don't match the previous
  cache's URLs, so status recomputes as "partial" or "none" and the
  user sees the "Download" button again. Old cache entries age out
  via Workbox's `ExpirationPlugin` and don't need explicit purge. The
  one gap today is `lesson-assets` (SWR) has no `ExpirationPlugin`
  attached — add one in this phase (cap ~500 entries / 90 days).

## Non-goals

- Supporting partial-unit downloads at lesson granularity in the UI.
  The unit remains the atomic download; per-lesson rows under a unit
  are a later UI pass.
- Supporting multi-locale pre-download in one shot. The modal downloads
  the active locale; the user switches locales and re-opens the modal
  if they need pirate offline.
- Changing the service-worker strategy mix. The Workbox routes in
  `sw.ts` are fine; this phase only changes what the main thread tells
  the SW to fetch.
- Fixing figure assets that are `<img src="/content/...">` strings
  instead of ES imports. That's a content-authoring convention problem;
  the plan here only *declares* that they exist so future work can
  address it.
- Service-worker skeleton changes. `sw.ts` stays a Workbox
  `injectManifest` entry under `web/` because `vite-plugin-pwa`'s
  registration lives in `web/vite.config.ts` and the precache manifest
  is per-build.

## What the headless core does

`@week0/offline/core` exports:

- `type AssetRef` — a tagged union over the things that need caching:
  ```ts
  type AssetRef =
    | { kind: "route-chunk"; to: string; params: object }
    | { kind: "same-origin-url"; url: string }
    | { kind: "bundle"; bundleKind: string; pin: string } // → /api/bundles/<k>/<p>
    | { kind: "vfs-seed"; starter: string }               // → files served by the starter loader
    | { kind: "figure"; url: string };                    // same-origin, image destination
  ```
- `type LessonAssetSource<LD = LessonDef>` — the strategy:
  ```ts
  interface LessonAssetSource<LD> {
    collect(lesson: LD, ctx: CollectCtx): AssetRef[];
  }
  ```
- `const assetSources: Record<LessonKind, LessonAssetSource>` — populated
  by callers via `registerAssetSource(kind, source)` so variants own their
  own entries (see below).
- `function collectLessonAssets(lesson, locale): AssetRef[]` — pure;
  resolves the right collector + always includes the `route-chunk` ref,
  dedupes by URL. Used by the Vite plugin at build time *and* by the
  dev-only fallback registry.
- `function resolveUrl(ref, origin): string` — mapping from `AssetRef` to a
  concrete URL the SW can fetch (`vfs-seed` → `/api/starters/<id>` or
  whatever the current loader is; `bundle` → `/api/bundles/<k>/<p>`).
  Build-time variant accepts a Vite `Rollup` output map so route chunks
  can be resolved to the actual content-hashed filenames.
- `function requestSWPrefetch(urls, { controller })` — the SW postMessage
  helper, hoisted from `web/src/offline/lesson-deps.ts`.
- `function createUnitDownloadedStatus(unitSlug, deps)` — Solid-agnostic
  store with a Solid adapter in `@week0/offline/solid`. Takes a
  `BroadcastChannel`-like and a `caches.open`-like so tests can mock.
  Walks the full `AssetRef[]` for the unit, not just route chunks — so
  a unit the user read without clicking Download still shows "cached"
  once the SW has caught its assets through its normal routes.

## Build-time asset graph

`@week0/offline/build` exports two Vite plugins:

```ts
export function lessonSizeManifestPlugin(): Plugin;
export function lessonAssetGraphPlugin(opts: {
  collectors: LessonCollectors;
  locales: readonly string[];
}): Plugin;
```

`lessonAssetGraphPlugin` runs after the chunk graph is known
(`generateBundle`) and:

1. Imports each variant's pure collector (`CodeRunner/offline.ts`,
   `Wire/offline.ts`, …) from `packages/editor` through the `collectors`
   arg. The plugin doesn't hard-code variant imports — the consumer
   (`web/vite.config.ts`) passes them in, so new variants show up in
   `web/` without touching `@week0/offline`.
2. Iterates the content index for each configured locale.
3. For every lesson, runs the collector, appends the `route-chunk` ref
   resolved to the matching `body.<locale>.mdx` chunk, and resolves each
   ref to a concrete URL.
4. Emits `dist/client/lesson-asset-graph.json`:

```jsonc
{
  "version": 1,
  "builtAt": 1733500000000,
  "locales": {
    "en": {
      "units": [
        {
          "slug": "intro-to-java",
          "lessons": [
            {
              "slug": "variables/declaration",
              "route": "/assets/variables-declaration.a1b2.js",
              "assets": [
                { "kind": "route-chunk", "url": "/assets/variables-declaration.a1b2.js" },
                { "kind": "bundle",      "url": "/api/bundles/jdk/<JDK_PIN>" },
                { "kind": "vfs-seed",    "url": "/api/starters/main-hello-world" }
              ]
            }
          ]
        }
      ]
    }
  }
}
```

The runtime fetches that file once, caches the parsed graph in-memory,
and the prefetcher reads straight from it — no content-index walk + no
per-lesson collector invocation at runtime for the modal.

Dev fallback: the plugin also emits an in-memory version of the graph
via a virtual module (`virtual:lesson-asset-graph`). In dev builds,
Vite serves it fresh on each change. `pnpm dev` has no
`/lesson-asset-graph.json` file, so the runtime falls back to `import(
"virtual:lesson-asset-graph")`. In prod, the virtual module isn't
imported — only the JSON file is fetched.

The build-time size-manifest code moves too: `@week0/offline/build` exports
`lessonSizeManifestPlugin(opts)` so `web/vite.config.ts` imports from the
package instead of the local `web/vite-plugins/`.

## Variant-owned collectors

Each variant exports a pure collector next to the variant code:

```
packages/editor/src/Variants/CodeRunner/offline.ts   -> code / sim
packages/editor/src/Variants/Wire/offline.ts         -> wire
packages/editor/src/Variants/Simulate/offline.ts     -> simulate
packages/editor/src/Variants/Reading/offline.ts      -> reading (route-chunk only)
packages/editor/src/Variants/Quiz/offline.ts         -> quiz    (route-chunk only)
```

Each file:

```ts
import type { CodeLessonDef } from "@week0/content";
import type { AssetRef, LessonCollector } from "@week0/offline/core";
import { JDK_PIN } from "@week0/bundling/pins";

export const codeCollector: LessonCollector<CodeLessonDef> = (lesson) => {
  const refs: AssetRef[] = [
    { kind: "bundle", bundleKind: "jdk", pin: JDK_PIN },
  ];
  if (lesson.starter) {
    refs.push({ kind: "vfs-seed", starter: lesson.starter });
  }
  // snippet bodies are already in the chunk graph via import(); nothing
  // extra to prefetch. Listed for future locale-split snippets.
  return refs;
};
```

`packages/editor/src/offline-collectors.ts` (new) exports a single
`collectors: LessonCollectors` object mapping each kind to its pure
collector. `web/vite.config.ts` passes it into
`lessonAssetGraphPlugin({ collectors })`. The runtime `web/src/offline/wiring.ts`
passes the same object into the dev fallback registry. One import, one
barrel, used in two places — no side-effect registration.

`packages/hardware` grows `src/offline/hardware-assets.ts` exporting a
helper that enumerates circuit JSON + caricature image URLs given a
`project` or starter id. Wire/Simulate's `offline.ts` imports that
helper. Hardware fixtures stay in `packages/hardware`, not `@week0/offline`
— ownership follows the data.

## Prefetcher rewrite (main thread)

`prefetchLessons` reads the baked `lesson-asset-graph.json` once per
session and walks it:

1. Resolve `locale → unit → lessons` from the graph.
2. For each lesson, call `router.preloadRoute` for the route-chunk ref
   (keeps TanStack's loader-data path warm) and collect the remaining
   `url` strings.
3. Batch all remaining URLs for the unit into one `PREFETCH` message to
   the SW. The SW's existing per-route Workbox strategies cache each
   URL naturally — no duplicated strategy code.

Batching matters: today the SW gets one `PREFETCH` per lesson. With
VFS seeds + figures + bundles, that's dozens per lesson — one message
per unit is enough. The SW already does `Promise.all` over the array.

The opportunistic path doesn't change: lessons the user navigates to
without pressing Download still cache through the SW's
`request.destination === "script"` + `wasm` + `/api/bundles/*` routes.
The Download button is the only difference — same URLs, fetched eagerly
in a batch instead of lazily on visit.

Progress reporting splits into `{ total, completed, current: { lesson,
asset } }` so the UI can show "chapter 2, lesson 3, figure 4 / 12"
rather than just "lesson 3 / 40". `UnitRow` keeps its single-line
summary; the modal gains a collapsible details row per in-flight
lesson.

## Cache invalidation

Nothing in this phase adds a hand-rolled version tag — existing
content-addressing covers it:

- **Route chunks** carry a Rollup content hash in the filename
  (`/assets/foo.<hash>.js`). A lesson edit changes the hash, the baked
  graph publishes the new URL, the old URL ages out via
  `ExpirationPlugin`.
- **R2 bundles** are per-pin (`JDK_PIN`, etc.). Bumping a pin changes
  the URL path (`/api/bundles/jdk/<new>`), the old entry ages out,
  status reflects the new pin.
- **Starter / snippet URLs** go through `/api/starters/<id>` + friends.
  When a starter's files change, we can either (a) fold a content hash
  into the URL at build time, or (b) rely on Workbox's network freshness
  (SWR). The graph-generation plugin picks (a) when the loader supports
  it — the content of a starter is known at build time, so emitting
  `/api/starters/<id>?v=<hash>` into the graph is cheap. The loader
  route ignores the query string and serves the current files. New
  hash → new URL → no cache hit → re-fetch. Old URLs expire.
- **`lesson-asset-graph.json` itself** is fetched NetworkFirst for
  freshness, same as `lesson-sizes.json` today. A stale graph gets
  replaced on the next navigation; the modal uses whichever is current
  at open time.
- **The `lesson-assets` cache** gains the `ExpirationPlugin` it's
  missing (cap 500 entries, 90 days). Without it, orphaned entries
  from renamed lessons accumulate forever.

The upshot: the user who downloaded a unit on build N, then returns
after build N+1 ships, sees the unit badge drop back to "partial"
(for any shared URLs still valid) or "none" (if everything changed).
They can press Download again and pay only the delta. This is the
behavior we want — stale offline copies would be worse than a visible
re-download prompt.

## Package layout

```
packages/offline/
  package.json             # name: @week0/offline
  tsconfig.json
  src/
    core/
      index.ts             # type + registry exports
      asset-ref.ts
      registry.ts          # registerAssetSource / assetSources / collectLessonAssets
      resolve-url.ts
      sw-protocol.ts       # PREFETCH message shape, broadcast channel name
      status.ts            # framework-agnostic unit-download store
    solid/
      index.ts
      createUnitDownloadedStatus.ts   # Solid adapter over core/status
      usePrefetcher.ts                # hook used by OfflineModal
    build/
      index.ts
      lesson-size-manifest.ts          # moved from web/vite-plugins/
      lesson-asset-graph.ts             # NEW: emits lesson-asset-graph.json
    test/
      registry.test.ts
      status.test.ts
      sw-protocol.test.ts
  README.md
```

`package.json` exports map:

```jsonc
{
  "exports": {
    "./core":  "./src/core/index.ts",
    "./solid": "./src/solid/index.ts",
    "./build": "./src/build/index.ts"
  }
}
```

Added to `pnpm-workspace.yaml` under `packages`. Nothing extra in
`allowBuilds`.

## Files moved / created / deleted

Moved (keep git history via `git mv`):

- `web/src/offline/prefetcher.ts`           → `packages/offline/src/core/prefetcher.ts`
  (split: core batching logic moves; the `useRouter` / `getLocale` wiring
  stays in `web/src/offline/wiring.ts`)
- `web/src/offline/lesson-deps.ts`          → `packages/offline/src/core/sw-protocol.ts`
  (just `requestSWPrefetch` + `PROGRESS_CHANNEL`; the kind→deps table is
  replaced by the registry, so delete, don't move)
- `web/src/offline/size-manifest.ts`        → `packages/offline/src/core/size-manifest.ts`
  (loader + format helpers)
- `web/src/offline/status.ts`               → `packages/offline/src/solid/createUnitDownloadedStatus.ts`
  + split framework-agnostic recompute into `packages/offline/src/core/status.ts`
- `web/vite-plugins/lesson-size-manifest.ts` → `packages/offline/src/build/lesson-size-manifest.ts`

Created:

- `packages/offline/src/core/registry.ts`
- `packages/offline/src/core/asset-ref.ts`
- `packages/offline/src/core/resolve-url.ts`
- `packages/offline/src/solid/usePrefetcher.ts`
- `packages/editor/src/Variants/CodeRunner/offline.ts`
- `packages/editor/src/Variants/Wire/offline.ts`
- `packages/editor/src/Variants/Simulate/offline.ts`
- `packages/editor/src/Variants/Reading/offline.ts`
- `packages/editor/src/Variants/Quiz/offline.ts`
- `packages/editor/src/offline-register.ts` (barrel importing the five
  side-effect files)
- `packages/hardware/src/offline/hardware-assets.ts`
- `web/src/offline/wiring.ts` (imports the barrel; invoked from
  `src/router.tsx` or `src/root.tsx` — one of the module-eval entry
  points so registration completes before the modal opens)

Stays in `web/`:

- `web/src/offline/OfflineModal.tsx` — reads `useRouter`, paraglide
  `m.*`, the install-prompt store. Rewires imports to `@week0/offline/*`.
- `web/src/offline/install-prompt-store.ts` — PWA `beforeinstallprompt`
  cache. Stays because it's deeply tied to `window` and used only here.
- `web/src/offline/sw.ts` — Workbox SW entry. Imports the broadcast
  channel name + PREFETCH message shape from `@week0/offline/core/sw-protocol`
  so the string constants aren't duplicated.
- `web/src/components/TopBar/TopBar.tsx` — opens the modal. Unchanged.

Deleted:

- `web/src/offline/lesson-deps.ts` — the hardcoded `kind → [JDK]` table
  is replaced by the registry.
- `web/vite-plugins/lesson-size-manifest.ts` — moved to the package.

## `vite.config.ts` + `wrangler.jsonc` touchpoints

- `web/vite.config.ts` swaps `import { lessonSizeManifest } from
  "./vite-plugins/lesson-size-manifest"` for `import {
  lessonSizeManifestPlugin } from "@week0/offline/build"`.
- No change in `wrangler.jsonc` — the SW entry path is unchanged, the
  emitted `lesson-sizes.json` lands in the same place.

## Bug observed before this plan

The 2026-12-07 user report ("the download menu only shows the first
course") is almost certainly `web/vite-plugins/lesson-size-manifest.ts`
emitting one lesson-per-chunk only — the plugin iterates
`chunk.moduleIds`, matches the first lesson path, and does `break`.
Multi-lesson chunks (any shared Rollup chunk that happens to pull two
lesson bodies through the lazy content glob) record only the first.
Four units × `break` after first match → for the common case of each
unit's lessons collapsing into a shared chunk, only one unit's lessons
show up in the manifest.

Fix lives in this phase (in the moved plugin): drop the `break`, record
every lesson path found in the chunk, and use `Set` semantics for the
per-unit lesson map so a lesson picked up from two chunks isn't
double-counted. Verification 6 below guards it.

Not splitting this off as a hotfix because the plugin moves in this
phase anyway; fixing in place now and then moving creates a merge
churn window. If the user wants the bug gone *now* in advance of the
rest of the phase, remove the `break` + add a one-line regression test
in `web/` and ship separately — I'd recommend that, actually.

## Verification

1. `pnpm --filter @week0/offline test` — registry resolves each kind;
   `collectLessonAssets` dedupes by URL across chunks + figures.
2. `pnpm --filter @week0/offline test` — `sw-protocol` posts exactly
   one batched message per `prefetchUnit` call with the expected URL
   count.
3. `pnpm --filter week0-web build` — clean. `dist/client/lesson-sizes.json`
   contains entries for every `content/units/<unit>/<chapter>/<lesson>/body.en.mdx`
   file on disk (count matches `find content/units -name 'body.en.mdx'
   | wc -l`). Guards the single-course regression.
4. `pnpm --filter week0-web test:e2e --grep "offline"` — new spec:
   open the modal, click "Download" on a unit that has `code` lessons,
   assert `/api/bundles/jdk/*` appears in Service Worker fetches and
   each starter's seed URL does too. Uses Playwright's `page.route` to
   intercept.
5. `pnpm --filter week0-web dev`, visit `/pirate/units/.../..`, open the
   modal, click "Download all" — assert the prefetched route-chunk
   requests include the `.pirate.mdx` chunks, not `.en.mdx`.
6. Build + run `pnpm --filter week0-web test` — the storybook project
   (`web/.storybook/preview.tsx`) doesn't pull in the registry
   accidentally through `~/offline/*` imports; only the modal surface
   should compose it.
7. `rg "lesson-deps"` is empty. `rg "offline-progress"` returns only
   the shared constant (sw.ts + core/sw-protocol.ts).
8. **Opportunistic-cache parity.** Spin up `pnpm --filter week0-web
   preview` (production build served locally so `lesson-asset-graph.json`
   exists), navigate through three lessons in a unit *without* opening
   the modal, reload, open the modal — the unit shows "partial" or
   "all" based on how many of its asset URLs the SW has cached.
   Downloading the unit afterwards is a no-op fetch-wise (304 /
   cache-hit for everything already warm).
9. **Invalidation.** Build, download a unit, bump a starter's source
   file, rebuild, reload. The unit badge drops to "partial" because the
   starter's `/api/starters/<id>?v=<old>` URL no longer matches the
   graph's `?v=<new>` URL. The modal's Download button is clickable again.

## Rollout order (within the phase)

1. Create `packages/offline` with core + solid + build; mirror current
   behavior verbatim (collectors live in the package itself as a
   transitional shim, output format unchanged — still just a size
   manifest + hardcoded JDK dep).
2. Add the `break`-bug fix to `lesson-size-manifest.ts` (now in the
   package) and the missing `ExpirationPlugin` on `lesson-assets`.
   Verify 3 + 8.
3. Swap `web/vite-plugins/*` + `web/src/offline/*` imports to
   `@week0/offline/*`. Delete `web/src/offline/lesson-deps.ts`.
   Everything still works.
4. Add `lessonAssetGraphPlugin`. Emit `lesson-asset-graph.json` with
   just route-chunk + JDK bundle entries. Switch the runtime prefetcher
   to read from it. Transitional-shim collectors still live in the
   package.
5. Move collectors to variant packages
   (`packages/editor/src/Variants/*/offline.ts` + the
   `offline-collectors.ts` barrel). Delete the shim. `web/vite.config.ts`
   + `web/src/offline/wiring.ts` both import the barrel.
6. Expand `CodeRunner/offline.ts` to emit `vfs-seed` refs with
   content-hashed query strings; expand `Wire/offline.ts` +
   `Simulate/offline.ts` with hardware fixtures from
   `packages/hardware/src/offline/hardware-assets.ts`.
7. Verify 1–8. Update the AI transparency log.

Each step after (1) leaves the app in a shippable state — you can
stop after any one and still have a working offline flow, just at the
coverage level that step implements.

## Out of scope — followups

- A "figures index" per lesson so `<img src="/content/...">` references
  can be enumerated without parsing MDX. Needs a remark plugin; defer.
- Multi-locale pre-download in one shot.
- Per-lesson rows under each unit in the modal.
- Replacing the SW with a hand-rolled one (Workbox is fine; the complaint
  was about what we tell it to fetch, not how it fetches).
- Moving the PWA install-prompt store into `@week0/offline` — tightly
  coupled to a specific `window` event and only used in one place.
