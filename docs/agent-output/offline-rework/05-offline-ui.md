# Phase 05 — offline UI: Units → Chapters → Lessons tree with deps panel

## Context

Today's `OfflineModal` (`web/src/offline/OfflineModal.tsx`) is a flat list: a
"Download all" tile, an "Add to homescreen" tile, and a flat `<ul>` of units
with per-unit download buttons. No chapter grouping, no per-lesson control, no
visibility into what bundles will be downloaded.

With phase 04's declarative asset descriptor + prefetcher API, the modal can
show the full tree and surface dependency information.

## End state

Two-pane modal:

```
┌── Offline access ───────────────────────────────────────────── × ─┐
│ Download all lessons                   ┌─ Dependencies ──────────┐│
│ 2.3 GB · [Download all]                │ Selected: simulate       ││
│                                        │   Drive to point         ││
│ ─── Units ──────────────────           │                          ││
│ ▼ 01 — Intro to week0  420 MB  [Dl]    │ Requires:                ││
│   ▼ 01 — Orientation   140 MB  [Dl]    │   ristretto  12 MB  ●    ││
│     ○ Editor tour       32 MB  [Dl]    │   jdk       140 MB  ●    ││
│     ◐ Running code      18 MB  [Dl]    │   wpilib     30 MB  ○    ││
│     ✓ Compiler errors   22 MB         │   practice-field 2 KB ○  ││
│     ...                                │                          ││
│   ▶ 02 — First robot   280 MB  [Dl]    │ ● already downloaded     ││
│ ▶ 02 — Java foundations  880 MB [Dl]   │ ○ will be downloaded     ││
│ ▶ 03 — Advanced Java    1 GB   [Dl]    │                          ││
│                                        │ Downloading these pulls  ││
│                                        │ them into IndexedDB; the │
│                                        │ lesson works offline     │
│                                        │ immediately after.       │
│                                        └──────────────────────────┘│
└───────────────────────────────────────────────────────────────────┘
```

- Left pane: collapsible tree. Units collapsed by default; expanding shows
  chapters; expanding a chapter shows lessons. Every row has: status glyph (`○`
  none / `◐` partial / `✓` full), name, size, download button.
- Right pane: dependencies for whatever row is currently focused/hovered. Lists
  each required `BundleKind` with its human name + size, color-coded by whether
  that bundle is already in IDB. Empty for `reading`/`quiz`/`wire` lessons.
- Top tile: "Download all" + global size.
- Separate tile (kept from today): Add to homescreen / PWA install.
- Progress strip appears across the bottom while any prefetch is in flight, same
  shape as today's modal.

## File-by-file

### `web/src/offline/OfflineModal.tsx` rewrite

Current component is ~310 lines of flat rendering. Rewrite with a tree-row
helper and a split pane. Key moves:

- Replace `loadSizeManifest()` with `loadLessonManifest()` from phase 02's
  expanded manifest. New shape has chapters as a level.
- Pull `content.lessonAssets()` / `content.chapterAssets()` /
  `content.unitAssets()` to get `bundles[]` for a selection.
- Track selection: either a `(unitSlug?, chapterSlug?, lessonSlug?)` triple or
  "all". The right pane reads from selection; selection defaults to whichever
  row the user last hovered or clicked (for keyboard-only users:
  `focusedRowKey`).
- Track downloaded status from `offline.bundles.listBundles()` +
  `offline.lessonBodies.listCachedLessons()` +
  `offline.recordings.listRecordings()`. The lesson row list is the primary
  source of truth for the "which lessons are downloaded?" question — one IDB
  point-lookup per `(lessonId, locale)`, no URL reverse-mapping, no
  `caches.keys()` walk. Memoize via `createMemo(() => buildStatusMap(...))`.
  Re-fetch when the broadcast channel (existing `PROGRESS_CHANNEL`) fires a
  `CACHED` message after a successful prefetch step, or when a prefetch progress
  callback reports completion.

### New hooks in `web/src/offline/status.ts`

Today's `createUnitDownloadedStatus(() => unitSlug)` becomes a hook family:

```ts
export function createLessonStatus(lessonId: () => string): Accessor<"none" | "partial" | "full">;
export function createChapterStatus(unitSlug: () => string, chapterSlug: () => string): Accessor<...>;
export function createUnitStatus(unitSlug: () => string): Accessor<...>;
export function createBundleStatus(kind: () => BundleKind): Accessor<"missing" | "present">;
```

Each one listens on the BroadcastChannel + a local IDB-listing signal that
refreshes on broadcast, and derives the status by checking whether every asset
in `lessonAssets()`/`chapterAssets()`/ `unitAssets()` is present in IDB.

### `OfflineRow` component

Single helper that renders one row in the tree, parameterized by depth (0 =
unit, 1 = chapter, 2 = lesson). Props:

```ts
type OfflineRowProps = {
  depth: 0 | 1 | 2;
  label: string;
  sizeBytes: number;
  status: "none" | "partial" | "full";
  expanded?: Accessor<boolean>;
  onToggle?: () => void;
  onDownload: () => void;
  onFocus: () => void;
  downloading: boolean;
};
```

Indentation = `depth * 16px`. Chevron for depth 0/1 only (leaves don't expand).
Download button on every row, disabled when `status === "full"`.

### Dependencies panel

```tsx
function DependenciesPanel(props: {
  bundles: readonly BundleKind[];
  manifest: Record<BundleKind, string>;
}) {
  return (
    <ul>
      <For each={props.bundles}>
        {(kind) => {
          const sha = props.manifest[kind];
          const present = createBundleStatus(() => kind);
          const metadata = BUNDLE_METADATA[kind]; // from @week0/kv/keys
          return (
            <li>
              <StatusDot state={present()} />
              <div>
                <div class="font-semibold">{metadata.humanName}</div>
                <div class="text-xs text-foreground-muted">
                  {metadata.humanDescription}
                </div>
              </div>
              <span class="font-mono text-xs">
                {formatBytes(sizeFor(kind, sha))}
              </span>
            </li>
          );
        }}
      </For>
    </ul>
  );
}
```

`BUNDLE_METADATA` is already defined in `@week0/kv/keys` (phase 00) with
humanName + humanDescription per kind. No new strings here — the KV keys package
is the single source of truth.

Sizes for bundles: today's `BUNDLES[name].approxBytes` goes away. Real sizes
come from the lesson manifest if we enrich it with bundle sizes at build time
(requires the Vite plugin to query R2 or read local
`.cache/bundles/<kind>-<sha>.tar.gz` sizes). Simpler v1: fetch
`/api/bundles/manifest` (phase 00) and extend the response to include
`sizeBytes` per kind, which the Worker reads from R2 object HEAD. Cheap, cached
60s.

### Triggering per-lesson download from the lesson route itself

Nice-to-have, not required: a small download icon in the lesson's top bar that
calls `prefetchLesson(content.lessonAssets(lesson, locale))` without opening the
modal. Lives in `web/src/components/TopBar/TopBar.tsx`, shown only when offline
is enabled. Can add in a follow-up.

### Palette compliance

Use palette-tracking utilities per CLAUDE.md: `text-foreground-muted`,
`text-foreground-subtle`, `border-background-offset`, `bg-background`,
`bg-background-offset`, `text-accent-primary` (progress bar),
`text-accent-danger` (destructive "Clear cache" affordance),
`text-diagnostic-success` (full-status glyph). No raw Tailwind colors.

## Verification

- Open the offline modal. Tree renders with every unit collapsed. Click a
  chevron: chapters appear. Click again: lessons appear with sizes + status
  dots.
- Hover a `simulate` lesson row. Dependencies panel shows ristretto, jdk,
  wpilib, practice-field with their human names from `BUNDLE_METADATA`. If some
  are already in IDB from a previous session, they show the "present" dot;
  others show "missing".
- Click the lesson's Download button. Only that lesson + its four bundles + its
  recording download. Progress bar shows step/total.
- Status dot flips to ✓ when done. Modal reflects the change without needing a
  reload (BroadcastChannel wiring).
- Download a chapter: every lesson in the chapter processes sequentially;
  chapter row glyph transitions none → partial → full.
- With all lessons downloaded, open DevTools → Application → IndexedDB: `week0`
  DB has rows for every lesson, bundle, and recording.
- Go offline. Open any downloaded lesson: all content renders, no failing
  fetches.
